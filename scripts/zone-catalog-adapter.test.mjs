import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeZoneCatalog } from './zone-catalog-adapter.mjs';

const identity = {
  id: 'identity-1',
  canonical_name: 'Sample Player',
  nationality: 'Bangladesh',
  height_cm: 180,
  strong_foot: 'Right',
  external_ids: { konami_id: 'KONAMI-1', profile: { team: 'Sample FC', age: 25 } },
  published: true
};

test('maps a zone player card and its JSONB detail fields to the player view model', () => {
  const result = normalizeZoneCatalog({
    identities: [identity],
    cards: [{
      id: 'card-1',
      identity_id: 'identity-1',
      source_id: 'source-1',
      card_name: 'Sample Player Epic',
      card_type: 'Epic',
      position: 'CF',
      overall: 98,
      max_overall: 102,
      playstyle: 'Goal Poacher',
      attributes: { 'Finishing': 95, 'Speed': 88 },
      skills: ['First-time Shot', 'Through Passing'],
      positions: { CF: 100, SS: 85 },
      card_image_url: 'https://example.org/card.png',
      verification_status: 'verified',
      published: true
    }],
    attributeKeys: ['Finishing', 'Speed', 'Ball Control']
  });

  assert.equal(result.players.length, 1);
  const player = result.players[0];
  assert.equal(player.name, 'Sample Player Epic');
  assert.equal(player.pos, 'CF');
  assert.equal(player.ovr, 98);
  assert.equal(player.max, 102);
  assert.equal(player.club, 'Sample FC');
  assert.equal(player.h, 180);
  assert.equal(player.age, 25);
  assert.equal(player.foot, 'R');
  assert.equal(player.attrs.Finishing, 95);
  assert.equal(player.attrs['Ball Control'], '—');
  assert.deepEqual(player.skills, ['First-time Shot', 'Through Passing']);
  assert.deepEqual(player.positions, { CF: 100, SS: 85 });
  assert.equal(player.imageUrl, 'https://example.org/card.png');
});

test('does not duplicate an identity already represented by a card', () => {
  const result = normalizeZoneCatalog({
    identities: [identity],
    cards: [{ id: 'card-1', identity_id: 'identity-1', position: 'CF', attributes: {}, skills: [], positions: {} }]
  });
  assert.equal(result.players.length, 1);
});

test('keeps a published identity without a card as an identity-only record', () => {
  const result = normalizeZoneCatalog({ identities: [identity] });
  assert.equal(result.players.length, 1);
  assert.equal(result.players[0].tier, 'Player identity');
  assert.equal(result.players[0].ovr, '—');
  assert.equal(result.players[0].externalPlayerKey, 'KONAMI-1');
});

test('normalizes manager columns and JSONB arrays without inventing values', () => {
  const result = normalizeZoneCatalog({
    managers: [{
      id: 'manager-1',
      name: 'Sample Manager',
      team: 'Sample FC',
      formation: '4-2-3-1',
      attacking_playstyle: 'Quick Counter',
      build_up: 'Short Pass',
      defensive_playstyle: 'Frontline Pressure',
      boosters: ['Technique'],
      link_up: [],
      verification_status: 'partial',
      published: true
    }]
  });
  assert.equal(result.managers.length, 1);
  assert.equal(result.managers[0].managerId, 'manager-1');
  assert.equal(result.managers[0].attacking_playstyle, 'Quick Counter');
  assert.deepEqual(result.managers[0].boosters, ['Technique']);
  assert.equal(result.managers[0].verification, 'partial');
});

test('ignores malformed optional JSONB values safely', () => {
  const result = normalizeZoneCatalog({
    cards: [{
      id: 'card-2',
      position: 'GK',
      attributes: null,
      skills: {},
      positions: null
    }]
  });
  assert.deepEqual(result.players[0].skills, []);
  assert.deepEqual(result.players[0].positions, {});
});
