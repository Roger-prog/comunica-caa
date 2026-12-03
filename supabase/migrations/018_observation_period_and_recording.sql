begin;
set local lock_timeout = '5s';

create function comunica_pronunciation_private.list_patient_observations(
  p_crianca_id uuid, p_before_time timestamptz, p_before_id uuid,
  p_from date, p_to date, p_snapshot timestamptz, p_limit integer
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_professional boolean := comunica_links_private.is_member(p_crianca_id);
  v_can_listen boolean := comunica_pronunciation_private.can_read(p_crianca_id);
  v_can_review boolean := comunica_pronunciation_private.professional_can_access(p_crianca_id, true);
  v_snapshot timestamptz := least(coalesce(p_snapshot, pg_catalog.statement_timestamp()), pg_catalog.statement_timestamp());
  v_today date := (pg_catalog.statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  v_start timestamptz;
  v_end timestamptz;
begin
  if v_uid is null or not (v_professional or comunica_links_private.can_view_child_as_guardian(p_crianca_id)) then
    raise insufficient_privilege using message = 'Patient observation access denied.';
  end if;
  if (p_before_time is null) <> (p_before_id is null)
    or (p_from is null) <> (p_to is null)
    or (p_from is not null and (p_from < date '2020-01-01' or p_to > v_today
      or p_from > p_to or p_to - p_from >= 366))
    or coalesce(p_limit, -1) not between 0 and 50 then
    raise invalid_parameter_value using message = 'Invalid observation filter.';
  end if;
  v_start := p_from::timestamp at time zone 'America/Sao_Paulo';
  v_end := (p_to + 1)::timestamp at time zone 'America/Sao_Paulo';
  return pg_catalog.jsonb_build_object(
    'can_write', v_professional,
    'can_attach', v_professional and v_can_review,
    'can_read_recordings', v_can_listen,
    'snapshot', v_snapshot,
    'items', case when p_limit = 0 then '[]'::jsonb else coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(page) order by page.created_at desc, page.id desc)
      from (
        select n.id, n.crianca_id as patient_id, c.nome as patient_name,
          coalesce(p.nome, 'Profissional') as author_name, p.professional_category as author_category,
          n.observation, n.created_at, n.updated_at, r.id as recording_id,
          r.practice as recording_practice, r.created_at as recording_created_at,
          coalesce(n.author_id = v_uid and case when n.recording_id is null
            then v_professional else v_can_review end, false) as can_edit
        from comunica_pronunciation_private.notes n
        join public.criancas c on c.id = n.crianca_id
        left join public.caa_profiles p on p.id = n.author_id
        left join comunica_pronunciation_private.recordings r
          on r.id = n.recording_id and r.crianca_id = n.crianca_id
        where n.crianca_id = p_crianca_id and n.created_at <= v_snapshot
          and (v_start is null or (n.created_at >= v_start and n.created_at < v_end))
          and (n.recording_id is null or (v_can_listen and r.expires_at > pg_catalog.now()))
          and (p_before_time is null or (n.created_at, n.id) < (p_before_time, p_before_id))
        order by n.created_at desc, n.id desc limit p_limit + 1
      ) page
    ), '[]'::jsonb) end
  );
end;
$$;

-- Retain the signature used by deployed clients during rollout.
create or replace function comunica_pronunciation_private.list_patient_observations(
  p_crianca_id uuid, p_before_time timestamptz, p_before_id uuid
)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select comunica_pronunciation_private.list_patient_observations(
    p_crianca_id, p_before_time, p_before_id, null, null, null, 50
  );
$$;

create function public.list_caa_patient_observations(
  p_crianca_id uuid, p_before_time timestamptz, p_before_id uuid,
  p_from date, p_to date, p_snapshot timestamptz, p_limit integer
)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select comunica_pronunciation_private.list_patient_observations(
    p_crianca_id, p_before_time, p_before_id, p_from, p_to, p_snapshot, p_limit
  );
$$;

create function comunica_pronunciation_private.write_patient_observation(
  p_crianca_id uuid, p_note_id uuid, p_observation text, p_delete boolean,
  p_recording_id uuid, p_change_recording boolean
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_note comunica_pronunciation_private.notes%rowtype;
  v_recording uuid;
  v_id uuid;
  v_now timestamptz;
begin
  if v_uid is null or not comunica_links_private.is_member(p_crianca_id) then
    raise insufficient_privilege using message = 'Writing observations requires an approved patient link.';
  end if;
  perform 1 from public.criancas c where c.id = p_crianca_id for no key update;
  if not found or not comunica_links_private.is_member(p_crianca_id) then
    raise insufficient_privilege using message = 'Writing observations requires an approved patient link.';
  end if;
  if p_delete is null or p_change_recording is null or (
    not p_delete and coalesce(pg_catalog.char_length(pg_catalog.btrim(p_observation)), 0) not between 1 and 2000
  ) then
    raise invalid_parameter_value using message = 'Invalid observation.';
  end if;
  if p_note_id is not null or p_delete then
    select n.* into v_note from comunica_pronunciation_private.notes n
    where n.id = p_note_id and n.crianca_id = p_crianca_id and n.author_id = v_uid;
    if not found then
      raise insufficient_privilege using message = 'Observation access denied.';
    end if;
  end if;
  v_recording := case when p_change_recording then p_recording_id else v_note.recording_id end;
  -- When changing a link, authorize both the existing and proposed recording.
  if v_note.recording_id is not null or v_recording is not null then
    if not comunica_pronunciation_private.professional_can_access(p_crianca_id, true) then
      raise insufficient_privilege using message = 'Observation recording access denied.';
    end if;
    for v_id in select distinct id from unnest(array[v_note.recording_id, v_recording]) as ids(id)
      where id is not null order by id
    loop
      perform 1 from comunica_pronunciation_private.recordings r
      where r.id = v_id and r.crianca_id = p_crianca_id and r.expires_at > pg_catalog.clock_timestamp()
      for key share;
      if not found then
        raise insufficient_privilege using message = 'Observation recording access denied.';
      end if;
    end loop;
  end if;
  v_now := pg_catalog.clock_timestamp();
  if p_delete then
    delete from comunica_pronunciation_private.notes n where n.id = p_note_id;
  elsif p_note_id is null then
    insert into comunica_pronunciation_private.notes
      (crianca_id, author_id, recording_id, observation, created_at, updated_at)
    values (p_crianca_id, v_uid, v_recording, pg_catalog.btrim(p_observation), v_now, v_now);
  else
    update comunica_pronunciation_private.notes n
    set recording_id = v_recording, observation = pg_catalog.btrim(p_observation), updated_at = v_now
    where n.id = p_note_id;
  end if;
end;
$$;

create or replace function comunica_pronunciation_private.write_patient_observation(
  p_crianca_id uuid, p_note_id uuid, p_observation text, p_delete boolean
)
returns void language sql security invoker set search_path = '' as $$
  select comunica_pronunciation_private.write_patient_observation(
    p_crianca_id, p_note_id, p_observation, p_delete, null, false
  );
$$;

create function public.save_caa_patient_observation(
  p_crianca_id uuid, p_note_id uuid, p_observation text, p_recording_id uuid
)
returns void language sql security invoker set search_path = '' as $$
  select comunica_pronunciation_private.write_patient_observation(
    p_crianca_id, p_note_id, p_observation, false, p_recording_id, true
  );
$$;

-- Revalidate just the versions that will appear in a report before downloading
-- it. No observations or recording metadata are returned by this check.
create function comunica_pronunciation_private.verify_report_observations(
  p_crianca_id uuid, p_note_ids uuid[], p_versions timestamptz[]
)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_count integer := cardinality(p_note_ids);
  v_can_listen boolean := comunica_pronunciation_private.can_read(p_crianca_id);
begin
  if auth.uid() is null or not comunica_links_private.is_member(p_crianca_id) then
    raise insufficient_privilege using message = 'Patient observation access denied.';
  end if;
  if coalesce(v_count, 0) not between 1 and 500 or v_count is distinct from cardinality(p_versions) then
    raise invalid_parameter_value using message = 'Invalid observation versions.';
  end if;
  return (
    select count(distinct n.id) = v_count
    from unnest(p_note_ids, p_versions) as entries(id, version)
    join comunica_pronunciation_private.notes n on n.id = entries.id
      and n.crianca_id = p_crianca_id and n.updated_at = entries.version
    left join comunica_pronunciation_private.recordings r
      on r.id = n.recording_id and r.crianca_id = n.crianca_id
    where n.recording_id is null or (v_can_listen and r.expires_at > pg_catalog.statement_timestamp())
  );
end;
$$;

create function public.verify_caa_report_observations(
  p_crianca_id uuid, p_note_ids uuid[], p_versions timestamptz[]
)
returns boolean language sql stable security invoker set search_path = '' as $$
  select comunica_pronunciation_private.verify_report_observations(p_crianca_id, p_note_ids, p_versions);
$$;

revoke all on function
  comunica_pronunciation_private.list_patient_observations(uuid, timestamptz, uuid, date, date, timestamptz, integer),
  comunica_pronunciation_private.write_patient_observation(uuid, uuid, text, boolean, uuid, boolean),
  public.list_caa_patient_observations(uuid, timestamptz, uuid, date, date, timestamptz, integer),
  public.save_caa_patient_observation(uuid, uuid, text, uuid),
  comunica_pronunciation_private.verify_report_observations(uuid, uuid[], timestamptz[]),
  public.verify_caa_report_observations(uuid, uuid[], timestamptz[])
from public, anon, authenticated;
grant execute on function
  comunica_pronunciation_private.list_patient_observations(uuid, timestamptz, uuid, date, date, timestamptz, integer),
  comunica_pronunciation_private.write_patient_observation(uuid, uuid, text, boolean, uuid, boolean),
  public.list_caa_patient_observations(uuid, timestamptz, uuid, date, date, timestamptz, integer),
  public.save_caa_patient_observation(uuid, uuid, text, uuid),
  comunica_pronunciation_private.verify_report_observations(uuid, uuid[], timestamptz[]),
  public.verify_caa_report_observations(uuid, uuid[], timestamptz[])
to authenticated;
notify pgrst, 'reload schema';
commit;
