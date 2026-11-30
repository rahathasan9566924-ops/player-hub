import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const sql = await readFile(new URL('../supabase/migrations/002_zone_atomic_catalog_import.sql', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('atomic Zone import RPC requires an authenticated allow-listed admin', () => {
  assert.match(sql, /if not public\.zone_is_admin\(\) then[\s\S]*?errcode = '42501'/i);
  assert.match(sql, /security invoker/i);
  assert.match(sql, /revoke all on function public\.zone_import_catalog_batch[\s\S]*?from public/i);
  assert.match(sql, /grant execute on function public\.zone_import_catalog_batch[\s\S]*?to authenticated/i);
});

test('Zone import refuses unapproved or missing source permission', () => {
  assert.match(sql, /v_reuse_permission is null or v_reuse_permission not in \('permitted','user_provided'\)/i);
});

test('Zone import always stores records as unpublished', () => {
  const insertStatements = sql.match(/insert into public\.zone_(?:player_identities|player_cards|managers)/gi) || [];
  assert.equal(insertStatements.length, 3);
  assert.match(sql, /false, nullif\(v_player->>'retrievedAt'/i);
  assert.match(sql, /false, nullif\(v_manager->>'retrievedAt'/i);
});

test('frontend shows Zone importer only after admin verification and calls the atomic RPC', () => {
  assert.match(html, /zoneBox\.style\.display="grid"/);
  assert.match(html, /zone_import_catalog_batch/);
  assert.match(html, /verifyCurrentAdmin\(\)/);
  assert.match(html, /DB_SCHEMA_MODE==="zone"/);
});
