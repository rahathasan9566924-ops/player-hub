# Zone catalog import package

Use this workflow only after the project owner confirms that the deployed Supabase database contains the reviewed `zone_*` tables and the source's reuse permission is documented.

## Prepare locally

Run:

```sh
node scripts/prepare-zone-catalog.mjs path/to/catalog.json path/to/zone-catalog-import.json
```

The script first runs `scripts/validate-catalog.mjs`. If validation fails, it stops without producing an import package. It has no Supabase client and performs no network requests or database writes.

## Output mapping

- `source`: a row for `zone_data_sources`. Match or create it by `(name, source_url)`.
- `identities`: rows for `zone_player_identities`. The stable external `playerId` becomes `source_record_id`; the stable source player identifier is retained under `external_ids.source_player_id` without assuming it is a KONAMI ID.
- `cards`: rows for `zone_player_cards`. Attributes, skills, and position proficiency are stored in their JSONB columns.
- `managers`: rows for `zone_managers`. Tactics and boosters/link-up data are mapped to the catalog columns.

All generated entity rows have `published: false`. Verification values remain `verified`, `partial`, or `unverified`, matching the migration's check constraints.

## UUID resolution is intentionally not automated

The generated package contains stable source record identifiers, not guessed database UUIDs. Before import:

1. Create or find the matching `zone_data_sources` row and obtain its UUID.
2. Set that UUID as `source_id` on every identity, card, and manager row.
3. For each card, match `identity_source_record_id` to the corresponding identity's `source_record_id`, obtain that identity UUID, set it as `identity_id`, then remove the helper field `identity_source_record_id` before inserting the card row.
4. Validate every foreign key and duplicate `(source_id, source_record_id)` pair.
5. Import identities before cards. Managers can be imported after the source row exists.
6. Review the import report and source permissions before any record is published.

Do not import the output JSON as-is: it is a preparation package containing helper fields, not a direct PostgREST payload.

## Safety limits

- Do not run the migration on a live project until the actual deployed schema and existing records have been checked.
- Do not use a service-role key in browser code.
- Do not change the existing frontend's table names until the live schema is confirmed.
- Do not publish data merely because it passed structural validation. Validation is not a licence or proof of accuracy.
- The current legacy Admin Dashboard still targets legacy table names and is not compatible with a database that only has the new `zone_*` schema.
