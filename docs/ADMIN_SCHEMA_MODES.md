# Admin Dashboard schema-aware behavior

The Admin Dashboard now detects the catalog schema before loading data.

## Zone catalog mode

When `zone_player_cards` exists and is readable through the configured Supabase client, the page:

1. Loads published `zone_player_identities`, `zone_player_cards`, and `zone_managers`.
2. Normalizes those records with `scripts/zone-catalog-adapter.mjs`.
3. Verifies the signed-in user through `zone_is_admin()`.
4. Keeps the legacy import controls hidden. The old import templates target different tables and must not write into the Zone catalog.

## Legacy mode

The page falls back to the legacy tables only when PostgREST explicitly reports that `zone_player_cards` is missing. In that mode it retains the existing legacy data queries and verifies administrators through `is_current_user_admin()`.

## Fail-closed behavior

If the Zone table exists but the query fails for permissions, RLS, or another reason, the connection reports an error. It does not silently fall back to the legacy schema.

If the schema is not identified, admin verification fails closed. An authenticated session alone never grants administrator privileges.

## Remaining work

- Build a dedicated Zone catalog import UI with source UUID matching, identity UUID resolution, dry-run preview, and import reports.
- Test against a non-production Supabase project that has the reviewed migration applied.
- Confirm the live project schema before any migration or write operation.
- Keep records unpublished until data provenance and reuse permissions have been checked.

This implementation does not apply migrations or write to Supabase.
