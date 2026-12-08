-- Lets a professional remove a patient profile that they created and nobody else uses.
begin;
set local lock_timeout = '5s';

create function public.delete_caa_professional_patient(p_crianca_id uuid, p_expected_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_child public.criancas;
begin
  if v_uid is null or not comunica_react_private.has_role('fonoaudiologo')
    or public.caa_admin_allowed() is distinct from true then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;

  select c.* into v_child from public.criancas c
    where c.id = p_crianca_id and c.usuario_id = v_uid
    for update;
  -- The self link only exists in profiles created by create_caa_professional_patient.
  if not found or not exists (
    select from public.caa_members m where m.crianca_id = p_crianca_id and m.professional_id = v_uid
  ) then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;
  if v_child.nome is distinct from p_expected_name then
    raise invalid_parameter_value using message = 'Confirm the patient name.';
  end if;
  if exists (select from public.caa_guardian_members g where g.crianca_id = p_crianca_id)
    or exists (select from public.caa_members m where m.crianca_id = p_crianca_id and m.professional_id <> v_uid) then
    raise foreign_key_violation using message = 'Shared patients cannot be deleted.';
  end if;
  -- Files are managed through the Storage API and must be removed first.
  if exists (select from comunica_board_private.symbol_images i
    where i.crianca_id = p_crianca_id and i.state <> 'retired') then
    raise object_not_in_prerequisite_state using message = 'Remove the patient photos first.';
  end if;

  delete from public.criancas where id = p_crianca_id;
end;
$$;

revoke all on function public.delete_caa_professional_patient(uuid, text) from public, anon, authenticated;
grant execute on function public.delete_caa_professional_patient(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
