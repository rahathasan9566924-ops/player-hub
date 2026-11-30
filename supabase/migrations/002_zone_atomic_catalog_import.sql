-- Atomic, admin-only import endpoint for the eFootball Zone 0.1 catalog.
-- Apply only after reviewing the deployed schema and backing up existing data.
-- This function is deliberately separate from migration 001 and is not executed here.

begin;

create or replace function public.zone_import_catalog_batch(
  p_source jsonb,
  p_players jsonb default '[]'::jsonb,
  p_managers jsonb default '[]'::jsonb,
  p_file_name text default 'catalog.json',
  p_file_sha256 text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source_id uuid;
  v_identity_id uuid;
  v_source_name text;
  v_source_url text;
  v_reuse_permission text;
  v_player jsonb;
  v_manager jsonb;
  v_identity jsonb;
  v_identity_count integer := 0;
  v_card_count integer := 0;
  v_manager_count integer := 0;
  v_batch_count integer := 0;
  v_imported integer;
begin
  if not public.zone_is_admin() then
    raise exception 'Administrator verification failed' using errcode = '42501';
  end if;

  if jsonb_typeof(p_source) <> 'object'
     or jsonb_typeof(coalesce(p_players, '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_managers, '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid catalog payload';
  end if;

  v_source_name := nullif(btrim(p_source->>'name'), '');
  v_source_url := nullif(btrim(p_source->>'url'), '');
  v_reuse_permission := p_source->>'reusePermission';

  if v_source_name is null or v_source_url is null then
    raise exception 'Source name and URL are required';
  end if;
  if v_reuse_permission is null or v_reuse_permission not in ('permitted','user_provided') then
    raise exception 'Source reuse permission is not approved';
  end if;
  if nullif(btrim(p_file_name), '') is null or p_file_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'A file name and SHA-256 hash are required';
  end if;

  insert into public.zone_data_sources
    (name, source_url, reuse_permission, attribution, notes)
  values
    (v_source_name, v_source_url, v_reuse_permission,
     nullif(p_source->>'attribution',''), nullif(p_source->>'notes',''))
  on conflict (name, source_url) do update set
    reuse_permission = excluded.reuse_permission,
    attribution = coalesce(excluded.attribution, public.zone_data_sources.attribution),
    notes = coalesce(excluded.notes, public.zone_data_sources.notes)
  returning id into v_source_id;

  for v_player in select value from jsonb_array_elements(coalesce(p_players, '[]'::jsonb))
  loop
    if nullif(btrim(v_player->>'playerId'), '') is null
       or nullif(btrim(v_player->>'cardId'), '') is null
       or nullif(btrim(v_player->>'name'), '') is null then
      raise exception 'Each player card requires playerId, cardId, and name';
    end if;

    insert into public.zone_player_identities
      (canonical_name, nationality, height_cm, strong_foot, external_ids,
       source_id, source_record_id, verification_status, published, retrieved_at)
    values
      (v_player->>'name', coalesce(v_player->>'nationality', v_player->>'country'),
       nullif(v_player->>'height','')::integer, nullif(v_player->>'foot',''),
       jsonb_build_object('source_player_id', v_player->>'playerId'),
       v_source_id, v_player->>'playerId',
       case when v_player->>'verification' in ('verified','partial','unverified')
         then v_player->>'verification' else 'unverified' end,
       false, nullif(v_player->>'retrievedAt','')::timestamptz)
    on conflict (source_id, source_record_id)
      where source_id is not null and source_record_id is not null
    do update set
      canonical_name = excluded.canonical_name,
      nationality = excluded.nationality,
      height_cm = excluded.height_cm,
      strong_foot = excluded.strong_foot,
      external_ids = excluded.external_ids,
      verification_status = excluded.verification_status,
      retrieved_at = excluded.retrieved_at,
      updated_at = now()
    returning id into v_identity_id;

    v_identity_count := v_identity_count + 1;

    insert into public.zone_player_cards
      (identity_id, source_id, source_record_id, card_name, card_type,
       pack_name, database_version, release_date, position, playstyle,
       overall, max_overall, attributes, skills, positions, card_image_url,
       raw_source_data, verification_status, published, retrieved_at)
    values
      (v_identity_id, v_source_id, v_player->>'cardId',
       coalesce(v_player->>'cardName',v_player->>'name'),
       nullif(v_player->>'cardType',''), nullif(v_player->>'pack',''),
       nullif(v_player->>'databaseVersion',''),
       nullif(v_player->>'releaseDate','')::date, v_player->>'pos',
       nullif(v_player->>'playstyle',''),
       nullif(v_player->>'ovr','')::integer,
       nullif(v_player->>'maxOvr','')::integer,
       coalesce(v_player->'attributes','{}'::jsonb),
       coalesce(v_player->'skills','[]'::jsonb),
       coalesce(v_player->'positions','{}'::jsonb),
       nullif(v_player->>'image',''),
       jsonb_build_object(
         'source',v_player->>'source',
         'source_url',v_player->>'sourceUrl',
         'retrieved_at',v_player->>'retrievedAt',
         'age',v_player->'age',
         'weight',v_player->'weight',
         'foot',v_player->>'foot',
         'nationality',v_player->>'nationality',
         'club',v_player->>'club',
         'league',v_player->>'league',
         'notes',v_player->>'notes'
       ),
       case when v_player->>'verification' in ('verified','partial','unverified')
         then v_player->>'verification' else 'unverified' end,
       false, nullif(v_player->>'retrievedAt','')::timestamptz)
    on conflict (source_id, source_record_id) do update set
      identity_id = excluded.identity_id,
      card_name = excluded.card_name,
      card_type = excluded.card_type,
      pack_name = excluded.pack_name,
      database_version = excluded.database_version,
      release_date = excluded.release_date,
      position = excluded.position,
      playstyle = excluded.playstyle,
      overall = excluded.overall,
      max_overall = excluded.max_overall,
      attributes = excluded.attributes,
      skills = excluded.skills,
      positions = excluded.positions,
      card_image_url = excluded.card_image_url,
      raw_source_data = excluded.raw_source_data,
      verification_status = excluded.verification_status,
      retrieved_at = excluded.retrieved_at,
      updated_at = now();
    v_card_count := v_card_count + 1;
  end loop;

  for v_manager in select value from jsonb_array_elements(coalesce(p_managers, '[]'::jsonb))
  loop
    if nullif(btrim(v_manager->>'managerId'), '') is null
       or nullif(btrim(v_manager->>'name'), '') is null then
      raise exception 'Each manager requires managerId and name';
    end if;

    insert into public.zone_managers
      (source_id, source_record_id, name, team, nationality, formation,
       attacking_playstyle, build_up, attacking_area, positioning,
       defensive_playstyle, containment_area, pressuring, defensive_line,
       compactness, boosters, link_up, raw_source_data, verification_status,
       published, retrieved_at)
    values
      (v_source_id, v_manager->>'managerId', v_manager->>'name',
       nullif(v_manager->>'team',''), nullif(v_manager->>'nationality',''),
       nullif(v_manager->>'formation',''),
       nullif(v_manager->>'attackingPlaystyle',''),
       nullif(v_manager->>'buildUp',''),
       nullif(v_manager->>'attackingArea',''),
       nullif(v_manager->>'positioning',''),
       nullif(v_manager->>'defensivePlaystyle',''),
       nullif(v_manager->>'containmentArea',''),
       nullif(v_manager->>'pressuring',''),
       nullif(v_manager->>'defensiveLine','')::numeric,
       nullif(v_manager->>'compactness','')::numeric,
       coalesce(v_manager->'boosters','[]'::jsonb),
       coalesce(v_manager->'linkUp','[]'::jsonb),
       jsonb_build_object('source',v_manager->>'source',
         'source_url',v_manager->>'sourceUrl',
         'retrieved_at',v_manager->>'retrievedAt',
         'notes',v_manager->>'notes'),
       case when v_manager->>'verification' in ('verified','partial','unverified')
         then v_manager->>'verification' else 'unverified' end,
       false, nullif(v_manager->>'retrievedAt','')::timestamptz)
    on conflict (source_id, source_record_id) do update set
      name = excluded.name,
      team = excluded.team,
      nationality = excluded.nationality,
      formation = excluded.formation,
      attacking_playstyle = excluded.attacking_playstyle,
      build_up = excluded.build_up,
      attacking_area = excluded.attacking_area,
      positioning = excluded.positioning,
      defensive_playstyle = excluded.defensive_playstyle,
      containment_area = excluded.containment_area,
      pressuring = excluded.pressuring,
      defensive_line = excluded.defensive_line,
      compactness = excluded.compactness,
      boosters = excluded.boosters,
      link_up = excluded.link_up,
      raw_source_data = excluded.raw_source_data,
      verification_status = excluded.verification_status,
      retrieved_at = excluded.retrieved_at,
      updated_at = now();
    v_manager_count := v_manager_count + 1;
  end loop;

  foreach v_imported in array array[v_identity_count, v_card_count, v_manager_count]
  loop
    if v_imported > 0 then v_batch_count := v_batch_count + 1; end if;
  end loop;

  if v_identity_count > 0 then
    insert into public.zone_import_batches
      (source_id, entity_type, file_name, file_sha256, row_count,
       imported_count, rejected_count, status, report)
    values (v_source_id, 'player_identity', p_file_name, p_file_sha256,
      v_identity_count, v_identity_count, 0, 'imported',
      jsonb_build_object('note','Imported atomically with player cards.'));
  end if;
  if v_card_count > 0 then
    insert into public.zone_import_batches
      (source_id, entity_type, file_name, file_sha256, row_count,
       imported_count, rejected_count, status, report)
    values (v_source_id, 'player_card', p_file_name, p_file_sha256,
      v_card_count, v_card_count, 0, 'imported', '{}'::jsonb);
  end if;
  if v_manager_count > 0 then
    insert into public.zone_import_batches
      (source_id, entity_type, file_name, file_sha256, row_count,
       imported_count, rejected_count, status, report)
    values (v_source_id, 'manager', p_file_name, p_file_sha256,
      v_manager_count, v_manager_count, 0, 'imported', '{}'::jsonb);
  end if;

  return jsonb_build_object(
    'source_id',v_source_id,
    'identities_imported',v_identity_count,
    'cards_imported',v_card_count,
    'managers_imported',v_manager_count,
    'batch_records_created',v_batch_count,
    'published',false
  );
end;
$$;

revoke all on function public.zone_import_catalog_batch(jsonb,jsonb,jsonb,text,text) from public;
grant execute on function public.zone_import_catalog_batch(jsonb,jsonb,jsonb,text,text) to authenticated;

commit;
