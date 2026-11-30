# Zone catalog Admin Import

The Zone-mode Admin Dashboard includes a JSON importer backed by the atomic RPC in migration 002.

## Required deployment order

1. Review migration 001 and confirm it matches the actual Supabase project's existing schema.
2. Back up the project and confirm whether any legacy tables contain records that must be retained.
3. Apply migration 001 only if the Zone catalog tables do not already exist and the schema has been approved.
4. Apply migration 002 to install `zone_import_catalog_batch`.
5. Add the owner's authenticated Supabase user UUID to `zone_admins` using a trusted SQL session. Do not expose a service-role key in the website.
6. Confirm the Admin Dashboard connects in Zone mode and `zone_is_admin()` returns true for the intended admin account.
7. Test with a small, non-production JSON file before importing real catalogue data.

Neither migration is applied by this repository workflow.

## JSON shape

```json
{
  "source": {
    "name": "Dataset name",
    "url": "https://example.org/dataset",
    "reusePermission": "permitted",
    "attribution": "Optional attribution",
    "notes": "Optional notes"
  },
  "players": [
    {
      "playerId": "stable-source-player-id",
      "cardId": "stable-source-card-id",
      "name": "Player name",
      "pos": "CF",
      "ovr": 90,
      "maxOvr": 95,
      "attributes": { "Finishing": 88 },
      "skills": ["First-time Shot"],
      "positions": { "CF": 100 },
      "source": "Dataset name",
      "sourceUrl": "https://example.org/player-card",
      "retrievedAt": "2026-11-30",
      "verification": "unverified"
    }
  ],
  "managers": [
    {
      "managerId": "stable-source-manager-id",
      "name": "Manager name",
      "formation": "4-2-3-1",
      "source": "Dataset name",
      "sourceUrl": "https://example.org/manager",
      "retrievedAt": "2026-11-30",
      "verification": "unverified"
    }
  ]
}
```

Player and manager arrays may be empty, but at least one must contain a record. Every player card must have `playerId`, `cardId`, `name`, and a supported `pos`. Every manager must have `managerId` and `name`. The same `playerId` is used to create or update the linked player identity; it is stored as `external_ids.source_player_id`, not assumed to be a KONAMI identifier.

## Import behavior

- The browser rechecks the signed-in admin using `zone_is_admin()`.
- The browser computes a SHA-256 hash and calls `zone_import_catalog_batch`.
- The SQL function rechecks admin membership, validates source reuse permission, and performs the complete import in one database transaction.
- Player identities are upserted before their cards. Managers are upserted in the same transaction.
- The RPC creates one `zone_import_batches` audit row per non-empty entity type.
- All records are forced to `published = false`; the JSON payload cannot publish them.
- A database constraint or validation error rolls back the entire RPC transaction.

## Important limits

- This interface accepts JSON, not CSV.
- The first version creates/updates identities from the player cards in the submitted file. Identity-only rows without a card are not imported by this RPC.
- The function does not establish licensing rights. `permitted` must be selected only when there is actual permission to reuse the source data and artwork. Use `user_provided` only for material supplied by the project owner with the right to provide it.
- The browser importer will fail until migration 002 is applied to the connected Supabase project.
- Do not apply either migration to production until the current schema and existing records have been reviewed and backed up.
