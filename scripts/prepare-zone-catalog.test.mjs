import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const script = new URL('./prepare-zone-catalog.mjs', import.meta.url);

function catalogue() {
  return {
    source: {
      name: 'Test dataset',
      url: 'https://example.org/data',
      reusePermission: 'permitted'
    },
    players: [{
      playerId: 'player-1',
      cardId: 'card-1',
      name: 'Test Player',
      pos: 'CF',
      ovr: 90,
      maxOvr: 95,
      attributes: { Finishing: 88 },
      skills: ['First-time Shot'],
      positions: { CF: 100 },
      source: 'Test dataset',
      sourceUrl: 'https://example.org/card-1',
      retrievedAt: '2026-11-30',
      verification: 'partial'
    }],
    managers: [{
      managerId: 'manager-1',
      name: 'Test Manager',
      formation: '4-2-3-1',
      attackingPlaystyle: 'Quick Counter',
      defensiveLine: 55,
      compactness: 60,
      boosters: ['Technique'],
      linkUp: [],
      source: 'Test dataset',
      sourceUrl: 'https://example.org/manager-1',
      retrievedAt: '2026-11-30',
      verification: 'unverified'
    }]
  };
}

test('prepares zone_* rows with JSONB details and unpublished defaults', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'zone-import-'));
  const input = join(dir, 'catalog.json');
  const output = join(dir, 'prepared.json');
  try {
    await writeFile(input, JSON.stringify(catalogue()));
    const result = spawnSync(process.execPath, [script.pathname, input, output], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const prepared = JSON.parse(await readFile(output, 'utf8'));
    assert.equal(prepared.format, 'efootball-zone-zone-catalog-v1');
    assert.equal(prepared.identities.length, 1);
    assert.equal(prepared.identities[0].source_record_id, 'player-1');
    assert.equal(prepared.identities[0].published, false);
    assert.equal(prepared.cards.length, 1);
    assert.equal(prepared.cards[0].source_record_id, 'card-1');
    assert.equal(prepared.cards[0].identity_source_record_id, 'player-1');
    assert.deepEqual(prepared.cards[0].attributes, { Finishing: 88 });
    assert.deepEqual(prepared.cards[0].skills, ['First-time Shot']);
    assert.equal(prepared.cards[0].verification_status, 'partial');
    assert.equal(prepared.cards[0].published, false);
    assert.equal(prepared.managers[0].attacking_playstyle, 'Quick Counter');
    assert.equal(prepared.managers[0].published, false);
    assert.match(prepared.linking.cardIdentityJoin, /identity_source_record_id/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('rejects a card without a stable identity identifier', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'zone-import-'));
  const input = join(dir, 'catalog.json');
  try {
    const data = catalogue();
    delete data.players[0].playerId;
    await writeFile(input, JSON.stringify(data));
    const result = spawnSync(process.execPath, [script.pathname, input], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /requires playerId/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('rejects duplicate source identity identifiers', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'zone-import-'));
  const input = join(dir, 'catalog.json');
  try {
    const data = catalogue();
    data.identities = [
      { playerId: 'player-1', name: 'One' },
      { playerId: 'player-1', name: 'Duplicate' }
    ];
    await writeFile(input, JSON.stringify(data));
    const result = spawnSync(process.execPath, [script.pathname, input], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Duplicate player identity/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
