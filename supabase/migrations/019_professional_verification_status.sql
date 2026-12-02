begin;
set local lock_timeout = '5s';

-- Keep a rejected request for the applicant to review and resubmit. Existing
-- requests are still pending, and no existing role or patient link changes.
alter table comunica_react_private.professional_requests add column rejected_at timestamptz;

drop function public.get_caa_account_options();
create function public.get_caa_account_options()
returns table (roles text[], professional_pending boolean, professional_category text,
  professional_registration text, professional_validated boolean, professional_rejected boolean)
language sql stable security definer set search_path = '' as $$
  select array(select r.role from comunica_react_private.account_roles r
      where r.user_id = p.id order by r.role),
    q.user_id is not null and q.rejected_at is null,
    case when q.user_id is not null and (q.rejected_at is null or professional_role.role is null)
      then q.category else p.professional_category end,
    case when q.user_id is not null and (q.rejected_at is null or professional_role.role is null)
      then q.registration else p.professional_registration end,
    p.professional_validated_at is not null, q.rejected_at is not null
  from public.caa_profiles p
  left join comunica_react_private.professional_requests q on q.user_id = p.id
  left join comunica_react_private.account_roles professional_role
    on professional_role.user_id = p.id and professional_role.role = 'fonoaudiologo'
  where p.id = auth.uid() and comunica_react_private.account_has_role(p.id, p.role);
$$;

create or replace function public.request_caa_account_role(p_expected_user_id uuid, p_role text,
  p_category text, p_registration text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_profile public.caa_profiles;
begin
  select p.* into v_profile from public.caa_profiles p where p.id = auth.uid() for update;
  if auth.uid() is distinct from p_expected_user_id
    or not comunica_react_private.account_has_role(auth.uid(), v_profile.role) then
    raise insufficient_privilege;
  end if;
  if p_role = 'responsavel' and v_profile.role = 'fonoaudiologo' then
    insert into comunica_react_private.account_roles (user_id, role) values (auth.uid(), p_role)
      on conflict do nothing;
  elsif p_role = 'fonoaudiologo' and v_profile.professional_validated_at is null then
    insert into comunica_react_private.professional_requests as q (user_id, category, registration)
      values (auth.uid(), p_category, nullif(pg_catalog.btrim(p_registration), ''))
      on conflict (user_id) do update set category = excluded.category,
        registration = excluded.registration, requested_at = pg_catalog.clock_timestamp(), rejected_at = null
      where q.rejected_at is not null;
    if not found then
      raise invalid_parameter_value using message = 'A professional request is already pending.';
    end if;
  else
    raise invalid_parameter_value using message = 'Choose an eligible profile.';
  end if;
end;
$$;

create or replace function public.review_caa_professional_role(p_user_id uuid, p_approved boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_request comunica_react_private.professional_requests;
begin
  if p_approved is null then raise invalid_parameter_value; end if;
  perform 1 from public.caa_profiles where id = p_user_id for update;
  if not found then return false; end if;

  if p_approved then
    delete from comunica_react_private.professional_requests
      where user_id = p_user_id and rejected_at is null returning * into v_request;
    if not found then return false; end if;
    insert into comunica_react_private.account_roles (user_id, role) values (p_user_id, 'fonoaudiologo')
      on conflict do nothing;
    update public.caa_profiles set professional_category = v_request.category,
      professional_registration = v_request.registration, professional_validated_at = pg_catalog.clock_timestamp()
      where id = p_user_id;
    return true;
  end if;

  update comunica_react_private.professional_requests set rejected_at = pg_catalog.clock_timestamp()
    where user_id = p_user_id and rejected_at is null;
  return found;
end;
$$;

revoke all on function public.get_caa_account_options(), public.request_caa_account_role(uuid,text,text,text),
  public.review_caa_professional_role(uuid,boolean) from public, anon, authenticated;
grant execute on function public.get_caa_account_options(), public.request_caa_account_role(uuid,text,text,text)
  to authenticated;

notify pgrst, 'reload schema';
commit;
