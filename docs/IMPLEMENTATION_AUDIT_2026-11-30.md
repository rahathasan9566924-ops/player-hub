# eFootball Zone 0.1 implementation audit

Audit date: 2026-11-30
Repository: `rahathasan9566924-ops/player-hub`
Base: `main` at `acdc0bf5545ff512e31bd319115edea91d62a8e5`
Working branch: `audit/training-calculator-foundation`

## Scope and safety

This is a read-only code review plus an implementation plan. No Supabase migration was run, no database rows were changed, and no production branch was modified. Changes for this work are isolated on the audit branch.

## Confirmed repository contents

- `index.html` contains the Player Hub UI, player detail tabs, comparison UI, manager list, Supabase client setup, admin sign-in, and CSV/JSON import UI.
- `scripts/validate-catalog.mjs` validates catalog records before import.
- `scripts/prepare-supabase-import.mjs` prepares unpublished CSV batches.
- Unit tests exist for catalog validation and CSV preparation.
- `supabase/migrations/001_zone_catalog_foundation.sql` defines additive `zone_*` tables and policies. The file itself says it has not been executed against Supabase.
- The repository contains no separate training-calculator module or page at this audit point.

## Findings requiring attention

### 1. Supabase schema naming mismatch

The migration defines `zone_player_identities`, `zone_player_cards`, `zone_managers`, and related `zone_*` tables. The browser code currently queries/imports unprefixed names such as `player_identities`, `player_cards`, `managers`, and `player_card_attributes`.

The browser code also reads some fields from a legacy `players` table. These names and columns do not directly match the new migration. Do not run the migration or change the frontend table names until the actual connected Supabase schema has been inspected and a deliberate compatibility/migration plan is approved.

### 2. Sample/community build data

The `BUILDS` constant in `index.html` contains demonstration build titles, usernames, vote counts, and descriptions. These are hard-coded prototype examples, not verified user submissions or actual community statistics. They should be labelled as examples or removed from public display until a real build submission and moderation system exists.

### 3. Catalog availability

The public player catalog is database-backed and the `SAMPLE_PLAYERS` array is empty in the inspected version. No verified player-card or manager records were found in the reviewed repository data files. Do not fabricate player ratings, skills, card artwork, or manager tactics to make the catalogue look populated.

### 4. Admin import safety

The import flow performs parent-reference checks and uses upsert batches. Keep imports unpublished by default. Before using it on the connected project, verify actual table names, primary keys, foreign keys, RLS policies, and a backup/restore path. Never use a service-role key in browser code.

## Training Calculator implementation plan

Build this as a separate, testable module before integrating it into the main Player Hub.

### User flow

1. Select a published player card from the database.
2. Show the selected card and its recorded base attributes.
3. Let the user choose a target position/playstyle or enter a manual training allocation.
4. Display progression-point budget, points allocated, and points remaining.
5. Show before/after attribute comparisons and a compact allocation summary.
6. Save named builds only after the calculation and data provenance are clear.

### Accuracy rules

- Never calculate from missing or guessed base attributes.
- Keep card version, level, booster state, and source/verification status attached to each calculation.
- Distinguish official/verified calculations from estimates.
- Do not claim exact in-game overall ratings unless the rating formula has been independently verified for the relevant game version and card context.
- Make the allocation rules versioned and covered by unit tests.
- Do not bundle copyrighted card artwork or scrape third-party databases.

### Proposed module boundaries

- `training-calculator.js`: pure calculation functions; no database or DOM access.
- `training-calculator.test.mjs`: unit tests for budget validation, allocation totals, and stat deltas.
- UI integration in `index.html` only after the calculation rules and source fields are confirmed.
- Optional saved builds should use a dedicated table only after the existing Supabase schema is inspected.

## Next engineering steps

1. Inspect the connected Supabase schema and RLS policies without modifying them.
2. Resolve the migration/frontend naming mismatch with a compatibility plan.
3. Add pure training-allocation functions and tests using explicitly user-entered/test fixture data.
4. Integrate the calculator UI with real published card records only after source fields and game-version rules are verified.
5. Replace hard-coded community-build examples with an honest empty state until real submissions are supported.

## Changes made in this audit

- Added this audit/implementation record on an isolated branch.
- No production code, Supabase schema, or user data changed.
