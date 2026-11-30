# eFootball Zone 0.1: implementation blockers

Status: repository review only. This document does not change the Supabase project or any existing records.

## Critical blocker: frontend and migration use different schemas

The current `index.html` queries the legacy schema:

- `players`
- `player_identities`
- `player_cards`
- `player_card_attributes`
- `player_card_skills`
- `player_card_positions`
- `managers`
- `manager_tactics)

The admin session check and import handler call `is_current_user_admin()`.

The checked-in migration `supabase/migrations/001_zone_catalog_foundation.sql` instead creates only these catalog tables:

- `zone_data_sources`
- `zone_player_identities`
- `zone_player_cards`
- `zone_managers`
- `zone_import_batches`
- `zone_admins`

It defines `zone_is_admin()`, not `is_current_user_admin()`. Player-card attributes, skills, and position ratings are JSONB columns on `zone_player_cards`, not separate child tables. The migration is explicitly marked for review and has not been executed by this project workflow.

**Effect:** the current website cannot be assumed to work with the new migration. Its multi-table connection check will fail if only the `zone_*` schema exists. Its admin check will also fail because it calls the old RPC name. Import templates target the legacy schema and cannot be sent to the new tables unchanged.

## Data-model mapping required before implementation

| Frontend concept | New catalog destination | Required conversion |
|---|---|---|
| Data source | `zone_data_sources` | Create or match source by name and URL; retain permission status |
| Player identity | `zone_player_identities` | `konami_id` becomes an external ID/source record identifier; map name, nationality, height, foot, verification |
| Player card | `zone_player_cards` | Resolve identity UUID and source UUID; map card ID to source record ID; map image URL and card metadata |
| Card attributes | `zone_player_cards.attributes` | Merge child rows into one JSON object |
| Card skills | `zone_player_cards.skills` | Convert skill rows into a JSON array |
| Card positions | `zone_player_cards.positions` | Convert proficiency rows into a JSON object |
| Manager | `zone_managers` | Resolve source UUID; map tactics to manager columns and JSON fields |
| Manager tactics | `zone_managers` | Merge tactic rows into the manager record |

The conversion must be explicit and validated. Do not guess UUIDs or silently discard source/provenance fields.

## Required safe implementation sequence

1. Confirm the actual deployed Supabase schema using read-only checks. Do not run migrations or write data as part of this check.
2. Choose one canonical schema. The additive `zone_*` catalog is the intended new design, but deployment status must be confirmed first.
3. Update the frontend read path to query the canonical schema and normalize rows into the existing player/manager display model.
4. Change admin verification to the canonical `zone_is_admin()` RPC and preserve the existing rule that only an explicitly allow-listed authenticated user can import.
5. Replace legacy import templates with source, identity, card, and manager import flows. Validate foreign keys, source permission, duplicate source IDs, and JSON structures before any write.
6. Make imports atomic per batch, record an import report, and keep records unpublished by default.
7. Add integration tests for schema mapping, admin denial, foreign-key failures, duplicate IDs, and partial-failure behavior.
8. Only after tests pass and the owner confirms the deployed schema, prepare a reviewed migration or deployment step.

## Other verified limitations

- The public catalog starts with an empty sample player array, so no real player or manager database is bundled.
- The current import loop writes batches of up to 100 rows sequentially. If a later batch fails, earlier batches may already have been written. The current parent checks reduce predictable foreign-key errors but do not make the overall import atomic.
- The import handler defaults records to unpublished, which is a good safety default. However, it currently uses the legacy table names and a `pending` verification default that does not match the new migration's allowed values (`verified`, `partial`, `unverified`).
- The current repository tests cover catalog validation and CSV preparation. They do not prove that the live Supabase schema, RLS policies, admin RPC, or import process work together.
- The training calculator is not yet a functioning progression calculator. Existing player detail/build UI is not evidence that automatic training allocation is implemented.

## Protection rules

- Never put a Supabase service-role or secret key in browser code.
- Do not run SQL against the live project until the actual schema and existing data are checked and the owner approves the exact migration.
- Do not publish imported data until its source and reuse permission have been reviewed.
- Do not represent KONAMI acknowledgement email as a content licence or approval.
