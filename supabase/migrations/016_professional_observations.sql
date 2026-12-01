begin;
set local lock_timeout = '5s';

-- Preserve existing recording observations in the same private table.
alter table comunica_pronunciation_private.notes
  add column crianca_id uuid references public.criancas(id) on delete cascade,
  add column created_at timestamptz,
  alter column recording_id drop not null;
update comunica_pronunciation_private.notes n
set crianca_id = r.crianca_id, created_at = n.updated_at
from comunica_pronunciation_private.recordings r where r.id = n.recording_id;
alter table comunica_pronunciation_private.notes
  alter column crianca_id set not null,
  alter column created_at set not null,
  alter column created_at set default clock_timestamp();
create index pronunciation_notes_patient_time
  on comunica_pronunciation_private.notes (crianca_id, created_at desc, id desc);

create function comunica_pronunciation_private.list_patient_observations(
  p_crianca_id uuid, p_before_time timestamptz, p_before_id uuid
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_professional boolean := comunica_links_private.is_member(p_crianca_id);
  v_can_listen boolean := comunica_pronunciation_private.can_read(p_crianca_id);
  v_can_review boolean := comunica_pronunciation_private.professional_can_access(p_crianca_id, true);
begin
  if v_uid is null or not (v_professional or comunica_links_private.can_view_child_as_guardian(p_crianca_id)) then
    raise insufficient_privilege using message = 'Patient observation access denied.';
  end if;
  if (p_before_time is null) <> (p_before_id is null) then
    raise invalid_parameter_value using message = 'Invalid observation cursor.';
  end if;
  return pg_catalog.jsonb_build_object(
    'can_write', v_professional,
    'items', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(page) order by page.created_at desc, page.id desc)
      from (
        select n.id, c.nome as patient_name, coalesce(p.nome, 'Profissional') as author_name,
          n.observation, n.created_at, n.updated_at, r.practice as recording_practice,
          r.created_at as recording_created_at,
          coalesce(n.author_id = v_uid and case when n.recording_id is null
            then v_professional else v_can_review end, false) as can_edit
        from comunica_pronunciation_private.notes n
        join public.criancas c on c.id = n.crianca_id
        left join public.caa_profiles p on p.id = n.author_id
        left join comunica_pronunciation_private.recordings r
          on r.id = n.recording_id and r.crianca_id = n.crianca_id
        where n.crianca_id = p_crianca_id
          and (n.recording_id is null or (v_can_listen and r.expires_at > pg_catalog.now()))
          and (p_before_time is null or (n.created_at, n.id) < (p_before_time, p_before_id))
        order by n.created_at desc, n.id desc limit 51
      ) page
    ), '[]'::jsonb)
  );
end;
$$;

create function comunica_pronunciation_private.write_patient_observation(
  p_crianca_id uuid, p_note_id uuid, p_observation text, p_delete boolean
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_note comunica_pronunciation_private.notes%rowtype;
  v_now timestamptz := pg_catalog.clock_timestamp();
begin
  if v_uid is null or not comunica_links_private.is_member(p_crianca_id) then
    raise insufficient_privilege using message = 'Writing observations requires an approved patient link.';
  end if;
  perform 1 from public.criancas c where c.id = p_crianca_id for no key update;
  if not found or not comunica_links_private.is_member(p_crianca_id) then
    raise insufficient_privilege using message = 'Writing observations requires an approved patient link.';
  end if;
  if p_delete is null or (not p_delete and coalesce(pg_catalog.char_length(pg_catalog.btrim(p_observation)), 0) not between 1 and 2000) then
    raise invalid_parameter_value using message = 'Invalid observation.';
  end if;
  if p_note_id is null and not p_delete then
    insert into comunica_pronunciation_private.notes (crianca_id, author_id, observation, created_at, updated_at)
    values (p_crianca_id, v_uid, pg_catalog.btrim(p_observation), v_now, v_now);
    return;
  end if;
  select n.* into v_note from comunica_pronunciation_private.notes n
  where n.id = p_note_id and n.crianca_id = p_crianca_id and n.author_id = v_uid;
  if not found or (v_note.recording_id is not null and (
    not comunica_pronunciation_private.professional_can_access(p_crianca_id, true)
    or not exists (select 1 from comunica_pronunciation_private.recordings r
      where r.id = v_note.recording_id and r.crianca_id = p_crianca_id and r.expires_at > pg_catalog.now())
  )) then
    raise insufficient_privilege using message = 'Observation access denied.';
  end if;
  if p_delete then
    delete from comunica_pronunciation_private.notes n where n.id = p_note_id;
  else
    update comunica_pronunciation_private.notes n
    set observation = pg_catalog.btrim(p_observation), updated_at = pg_catalog.clock_timestamp()
    where n.id = p_note_id;
  end if;
end;
$$;

create function public.list_caa_patient_observations(
  p_crianca_id uuid, p_before_time timestamptz, p_before_id uuid
)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select comunica_pronunciation_private.list_patient_observations(p_crianca_id, p_before_time, p_before_id);
$$;
create function public.save_caa_patient_observation(p_crianca_id uuid, p_note_id uuid, p_observation text)
returns void language sql security invoker set search_path = '' as $$
  select comunica_pronunciation_private.write_patient_observation(p_crianca_id, p_note_id, p_observation, false);
$$;
create function public.delete_caa_patient_observation(p_crianca_id uuid, p_note_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select comunica_pronunciation_private.write_patient_observation(p_crianca_id, p_note_id, null, true);
$$;

-- Keep the existing inline recording editor and earlier clients compatible.
create function comunica_pronunciation_private.save_recording_note(p_id uuid, p_observation text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_child uuid;
  v_now timestamptz := pg_catalog.clock_timestamp();
begin
  v_child := comunica_pronunciation_private.readable_recording(p_id);
  perform 1 from public.criancas c where c.id = v_child for no key update;
  if not found or not comunica_pronunciation_private.professional_can_access(v_child, true)
    or comunica_pronunciation_private.readable_recording(p_id) is distinct from v_child then
    raise insufficient_privilege using message = 'Professional observation permission required.';
  end if;
  if coalesce(pg_catalog.char_length(pg_catalog.btrim(p_observation)), 0) not between 1 and 2000 then
    raise invalid_parameter_value using message = 'Invalid observation.';
  end if;
  insert into comunica_pronunciation_private.notes (crianca_id, recording_id, author_id, observation, created_at, updated_at)
  values (v_child, p_id, auth.uid(), pg_catalog.btrim(p_observation), v_now, v_now)
  on conflict (recording_id, author_id) do update
  set observation = excluded.observation, updated_at = pg_catalog.clock_timestamp();
end;
$$;
create or replace function public.save_caa_pronunciation_note(p_id uuid, p_observation text)
returns void language sql security invoker set search_path = '' as $$
  select comunica_pronunciation_private.save_recording_note(p_id, p_observation);
$$;

revoke all on function comunica_pronunciation_private.list_patient_observations(uuid, timestamptz, uuid),
  comunica_pronunciation_private.write_patient_observation(uuid, uuid, text, boolean),
  comunica_pronunciation_private.save_recording_note(uuid, text),
  public.list_caa_patient_observations(uuid, timestamptz, uuid),
  public.save_caa_patient_observation(uuid, uuid, text),
  public.delete_caa_patient_observation(uuid, uuid),
  public.save_caa_pronunciation_note(uuid, text)
from public, anon, authenticated;
grant usage on schema comunica_pronunciation_private to authenticated;
grant execute on function comunica_pronunciation_private.list_patient_observations(uuid, timestamptz, uuid),
  comunica_pronunciation_private.write_patient_observation(uuid, uuid, text, boolean),
  comunica_pronunciation_private.save_recording_note(uuid, text),
  public.list_caa_patient_observations(uuid, timestamptz, uuid),
  public.save_caa_patient_observation(uuid, uuid, text),
  public.delete_caa_patient_observation(uuid, uuid),
  public.save_caa_pronunciation_note(uuid, text)
to authenticated;
notify pgrst, 'reload schema';
commit;
