/**
 * Prepare zone_* Supabase rows from a validated catalogue.
 *
 * This is a dry-run formatter only. It does not connect to Supabase, resolve
 * database UUIDs, or write data. The owner must create/match the source row
 * and resolve source_id before importing the generated records.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const inputPath = process.argv[2];
const outputPath = resolve(process.argv[3] || 'zone-catalog-import.json');
if (!inputPath) {
  console.error('Usage: node scripts/prepare-zone-catalog.mjs catalog.json [output.json]');
  process.exit(2);
}

const validation = spawnSync(
  process.execPath,
  [new URL('./validate-catalog.mjs', import.meta.url).pathname, inputPath],
  { encoding: 'utf8' }
);
if (validation.status !== 0) {
  process.stderr.write(validation.stderr || validation.stdout);
  process.exit(validation.status || 1);
}

const input = JSON.parse(await readFile(inputPath, 'utf8'));
const source = input.source;
const identitiesByPlayerId = new Map();

for (const identity of input.identities || []) {
  if (!identity.playerId) throw new Error('Each identity requires playerId.');
  const key = String(identity.playerId);
  if (identitiesByPlayerId.has(key)) throw new Error('Duplicate player identity: ' + key);
  identitiesByPlayerId.set(key, identity);
}

for (const player of input.players || []) {
  if (!player.playerId) throw new Error('Player card ' + player.cardId + ' requires playerId.');
  const key = String(player.playerId);
  if (!identitiesByPlayerId.has(key)) {
    identitiesByPlayerId.set(key, {
      playerId: key,
      name: player.name,
      nationality: player.nationality || null,
      height: player.height ?? null,
      foot: player.foot || null,
      source: player.source,
      sourceUrl: player.sourceUrl
    });
  }
}

function sourceRecordId(value, label) {
  if (value === null || value === undefined || String(value).trim() === '') {
    throw new Error(label + ' must have a stable source record identifier.');
  }
  return String(value);
}

const sourceRow = {
  name: source.name,
  source_url: source.url,
  reuse_permission: source.reusePermission,
  attribution: source.attribution || null,
  notes: source.notes || null
};

const identityRows = [...identitiesByPlayerId.values()].map(identity => ({
  source_record_id: sourceRecordId(identity.playerId, 'Identity playerId'),
  canonical_name: identity.name,
  nationality: identity.nationality || identity.country || null,
  height_cm: identity.height ?? null,
  strong_foot: identity.foot || null,
  external_ids: { konami_id: String(identity.playerId) },
  verification_status: identity.verification || 'unverified',
  published: false,
  retrieved_at: identity.retrievedAt || null
}));

const identityIdByPlayerId = new Map(
  [...identitiesByPlayerId.keys()].map(id => [id, null])
);

const cardRows = (input.players || []).map(player => ({
  source_record_id: sourceRecordId(player.cardId, 'Player cardId'),
  identity_source_record_id: sourceRecordId(player.playerId, 'Player playerId'),
  card_name: player.cardName || player.name,
  card_type: player.cardType || null,
  pack_name: player.pack || null,
  database_version: player.databaseVersion || null,
  release_date: player.releaseDate || null,
  position: player.pos,
  playstyle: player.playstyle || null,
  overall: player.ovr ?? null,
  max_overall: player.maxOvr ?? null,
  attributes: player.attributes || {},
  skills: player.skills || [],
  positions: player.positions || {},
  card_image_url: player.image || null,
  raw_source_data: {
    source: player.source,
    source_url: player.sourceUrl,
    retrieved_at: player.retrievedAt,
    age: player.age ?? null,
    weight: player.weight ?? null,
    foot: player.foot || null,
    nationality: player.nationality || null,
    club: player.club || null,
    league: player.league || null,
    notes: player.notes || null
  },
  verification_status: player.verification || 'unverified',
  published: false,
  retrieved_at: player.retrievedAt
}));

const managerRows = (input.managers || []).map(manager => ({
  source_record_id: sourceRecordId(manager.managerId, 'Manager managerId'),
  name: manager.name,
  team: manager.team || null,
  nationality: manager.nationality || null,
  formation: manager.formation || null,
  attacking_playstyle: manager.attackingPlaystyle || null,
  build_up: manager.buildUp || null,
  attacking_area: manager.attackingArea || null,
  positioning: manager.positioning || null,
  defensive_playstyle: manager.defensivePlaystyle || null,
  containment_area: manager.containmentArea || null,
  pressuring: manager.pressuring || null,
  defensive_line: manager.defensiveLine ?? null,
  compactness: manager.compactness ?? null,
  boosters: manager.boosters || [],
  link_up: manager.linkUp || [],
  raw_source_data: {
    source: manager.source,
    source_url: manager.sourceUrl,
    retrieved_at: manager.retrievedAt,
    notes: manager.notes || null
  },
  verification_status: manager.verification || 'unverified',
  published: false,
  retrieved_at: manager.retrievedAt
}));

const output = {
  format: 'efootball-zone-zone-catalog-v1',
  dryRun: true,
  source: sourceRow,
  identities: identityRows,
  cards: cardRows,
  managers: managerRows,
  linking: {
    cardIdentityJoin: 'Match cards[].identity_source_record_id to identities[].source_record_id, then set cards[].identity_id to the matched UUID.',
    sourceJoin: 'Create or match zone_data_sources by (name, source_url), then set source_id on every identity, card, and manager row.',
    note: 'No UUIDs are generated here. All records remain unpublished.'
  }
};

await writeFile(outputPath, JSON.stringify(output, null, 2) + '\n', 'utf8');
console.log('ZONE CATALOG PACKAGE READY');
console.log('Identities: ' + identityRows.length);
console.log('Cards: ' + cardRows.length);
console.log('Managers: ' + managerRows.length);
console.log('Output: ' + outputPath);
console.log('Dry-run only. No Supabase connection or database writes were performed.');
