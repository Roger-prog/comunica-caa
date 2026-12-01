begin;
set local lock_timeout = '5s';

-- Serialize a staged upload with account deletion and patient access changes.
-- Keep authorization checks at both sides of the locks to avoid locking an
-- unrelated patient's row and to honor the current link if it changed.
create or replace function comunica_board_private.can_upload_image(p_path text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_patient uuid;
begin
  select i.crianca_id into v_patient from comunica_board_private.symbol_images i
    where i.path = p_path and i.uploaded_by = v_actor and i.state = 'staged'
      and i.expires_at > pg_catalog.clock_timestamp();
  if not found or not comunica_board_private.can_edit(v_patient) then return false; end if;

  -- Account deletion locks the profile before locking an owned patient.
  perform 1 from public.caa_profiles p where p.id = v_actor for key share;
  if not found then return false; end if;
  perform 1 from public.criancas c where c.id = v_patient for share;
  if not found or not comunica_board_private.can_edit(v_patient) then return false; end if;

  return exists (
    select from comunica_board_private.symbol_images i
    where i.path = p_path and i.crianca_id = v_patient and i.uploaded_by = v_actor
      and i.state = 'staged' and i.expires_at > pg_catalog.clock_timestamp()
  );
end;
$$;

-- Deleting audio must serialize with a guardian's removal or a handoff to a
-- new titular before deciding whether this actor still has permission.
create or replace function public.delete_caa_pronunciation(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_patient uuid;
  v_recorder uuid;
begin
  select r.crianca_id, r.captured_by into v_patient, v_recorder
  from comunica_pronunciation_private.recordings r where r.id = p_id;
  if not found or not (comunica_links_private.owns_child(v_patient)
    or (v_recorder is not distinct from auth.uid() and comunica_links_private.can_edit_child_as_guardian(v_patient))) then
    raise insufficient_privilege using message = 'Recording access denied.';
  end if;

  perform 1 from public.criancas c where c.id = v_patient for no key update;
  if not found or not (comunica_links_private.owns_child(v_patient)
    or (v_recorder is not distinct from auth.uid() and comunica_links_private.can_edit_child_as_guardian(v_patient))) then
    raise insufficient_privilege using message = 'Recording access denied.';
  end if;
  delete from comunica_pronunciation_private.recordings r where r.id = p_id and r.crianca_id = v_patient;
end;
$$;

commit;
