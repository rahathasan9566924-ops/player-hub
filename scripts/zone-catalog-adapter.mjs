/**
 * Normalize rows from the eFootball Zone 0.1 zone_* catalog into the
 * existing Player Hub view model.
 *
 * Pure functions only: no Supabase client, network access, or database writes.
 */

const POSITION_SET = new Set([
  'GK', 'CB', 'LB', 'RB', 'DMF', 'CMF', 'AMF', 'LMF', 'RMF',
  'LWF', 'RWF', 'SS', 'CF'
]);

function objectOrEmpty(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function listOrEmpty(value) {
  return Array.isArray(value) ? value : [];
}

function numberOrZero(...values) {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function footCode(value) {
  const foot = String(value ?? '').trim().toLowerCase();
  if (foot === 'left') return 'L';
  if (foot === 'right') return 'R';
  if (foot === 'both') return 'B';
  return '';
}

function externalPlayerKey(identity) {
  const ids = objectOrEmpty(identity.external_ids);
  const konamiId = ids.konami_id ?? ids.konamiId ?? ids.player_id ?? ids.playerId ?? ids.source_player_id;
  return konamiId == null ? null : String(konamiId);
}

function indexIdentities(identities) {
  const byId = new Map();
  for (const identity of listOrEmpty(identities)) {
    if (!identity || identity.id == null) continue;
    byId.set(String(identity.id), identity);
  }
  return byId;
}

function normalizePlayerIdentity(identity, index, cardIdentityIds, attributeKeys) {
  const ids = objectOrEmpty(identity.external_ids);
  const key = externalPlayerKey(identity);
  const isRepresentedByCard = cardIdentityIds.has(String(identity.id));
  const payload = objectOrEmpty(ids.profile);
  const attrs = Object.fromEntries(attributeKeys.map(name => [name, '—']));
  const country = identity.nationality || '';
  return {
    id: 'zone-identity-' + String(identity.id ?? index),
    identityId: identity.id ?? null,
    name: identity.canonical_name || 'Unknown player',
    club: [payload.team, country].filter(Boolean).join(' · '),
    pos: POSITION_SET.has(payload.position) ? payload.position : '—',
    ovr: '—',
    max: '—',
    tier: 'Player identity',
    h: numberOrZero(identity.height_cm, payload.height_cm),
    w: numberOrZero(payload.weight_kg),
    age: numberOrZero(payload.age),
    foot: footCode(identity.strong_foot || payload.foot),
    playstyle: '',
    attrs,
    skills: [],
    gold: [],
    positions: {},
    externalPlayerKey: key,
    hasCard: isRepresentedByCard
  };
}

function normalizeZonePlayerCard(card, identity, index, attributeKeys) {
  const attributes = objectOrEmpty(card.attributes);
  const positions = objectOrEmpty(card.positions);
  const payload = objectOrEmpty(card.raw_source_data);
  const profile = objectOrEmpty(identity?.external_ids).profile || {};
  const attrs = Object.fromEntries(attributeKeys.map(name => [name, '—']));
  for (const [key, value] of Object.entries(attributes)) {
    attrs[key] = value ?? '—';
  }
  const positionRatings = Object.fromEntries(
    Object.entries(positions).map(([key, value]) => [key, value ?? '—'])
  );
  const name = card.card_name || identity?.canonical_name || 'Unknown player';
  return {
    id: 'zone-card-' + String(card.id ?? index),
    cardId: card.id ?? null,
    identityId: card.identity_id ?? null,
    name,
    club: payload.team || profile.team || '',
    pos: card.position || '—',
    ovr: card.overall ?? '—',
    max: card.max_overall ?? card.overall ?? '—',
    tier: card.card_type || 'eFootball',
    h: numberOrZero(identity?.height_cm, payload.height_cm, profile.height_cm),
    w: numberOrZero(payload.weight_kg, profile.weight_kg),
    age: numberOrZero(payload.age, profile.age),
    foot: footCode(identity?.strong_foot || payload.foot || profile.foot),
    playstyle: card.playstyle || payload.playstyle || '',
    attrs,
    skills: listOrEmpty(card.skills).filter(skill => typeof skill === 'string'),
    gold: listOrEmpty(payload.gold),
    positions: positionRatings,
    imageUrl: card.card_image_url || '',
    verification: card.verification_status || 'unverified',
    sourceId: card.source_id ?? null,
    published: card.published === true
  };
}

function normalizeZoneManager(manager) {
  const raw = objectOrEmpty(manager.raw_source_data);
  return {
    ...manager,
    managerId: manager.id ?? null,
    nationality: manager.nationality || '',
    formation: manager.formation || '',
    attacking_playstyle: manager.attacking_playstyle || '',
    build_up: manager.build_up || '',
    defensive_playstyle: manager.defensive_playstyle || '',
    team: manager.team || '',
    boosters: listOrEmpty(manager.boosters),
    link_up: listOrEmpty(manager.link_up),
    sourceId: manager.source_id ?? null,
    verification: manager.verification_status || 'unverified',
    published: manager.published === true,
    rawSourceData: raw
  };
}

/**
 * Convert the three published zone_* result sets into UI records.
 * Attribute labels are supplied by the caller so this module stays UI-agnostic.
 */
export function normalizeZoneCatalog({ identities = [], cards = [], managers = [], attributeKeys = [] } = {}) {
  const identityById = indexIdentities(identities);
  const cardIdentityIds = new Set(
    listOrEmpty(cards).map(card => card?.identity_id).filter(id => id != null).map(String)
  );
  const players = listOrEmpty(cards).map((card, index) =>
    normalizeZonePlayerCard(
      card,
      card?.identity_id == null ? null : identityById.get(String(card.identity_id)),
      index,
      attributeKeys
    )
  );
  const identityOnlyPlayers = listOrEmpty(identities)
    .filter(identity => identity && identity.published === true && !cardIdentityIds.has(String(identity.id)))
    .map((identity, index) =>
      normalizePlayerIdentity(identity, index, cardIdentityIds, attributeKeys)
    );
  return {
    players: [...players, ...identityOnlyPlayers],
    managers: listOrEmpty(managers).map(normalizeZoneManager)
  };
}
