begin;
create schema if not exists comunica_offline;
revoke all on schema comunica_offline from public, anon, authenticated;
create table comunica_offline.devices (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  patient uuid not null references public.criancas(id) on delete cascade,
  enrolled timestamptz not null default now(),
  last_change uuid
);
create index offline_owner on comunica_offline.devices(owner);
create index offline_patient on comunica_offline.devices(patient);
alter table comunica_offline.devices enable row level security;
revoke all on comunica_offline.devices from public, anon, authenticated;

-- The unguessable enrollment ID is a read-only revocation probe. An expired
-- session must still be able to discover revocation without exposing names.
create function public.offline_active(device uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from comunica_offline.devices d
    join public.criancas c on c.id=d.patient and c.usuario_id=d.owner
    join public.caa_profiles p on p.id=d.owner and p.role='responsavel'
    where d.id=device);
$$;
create function public.offline_enroll(profile_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
  if public.caa_admin_allowed() is not true or not exists(
    select 1 from public.criancas c join public.caa_profiles p on p.id=c.usuario_id
    where c.id=profile_id and c.usuario_id=auth.uid() and p.role='responsavel'
  ) then raise insufficient_privilege; end if;
  insert into comunica_offline.devices(owner,patient) values(auth.uid(),profile_id) returning id into new_id;
  return new_id;
end;
$$;
create function public.offline_devices() returns table(id uuid,enrolled timestamptz)
language sql stable security definer set search_path='' as $$
  select d.id,d.enrolled from comunica_offline.devices d
  where d.owner=auth.uid() and public.caa_admin_allowed() order by d.enrolled desc;
$$;
create function public.offline_revoke(device uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if public.caa_admin_allowed() is not true then raise insufficient_privilege; end if;
  delete from comunica_offline.devices where id=device and owner=auth.uid();
end;
$$;
-- Use the latest raw settings to preserve unknown fields and layout. The existing
-- board RPC locks and checks the expected version even if another editor races.
create function public.offline_apply(device uuid, operation uuid, expected integer, changes jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare d comunica_offline.devices; current_settings jsonb;
begin
  select * into d from comunica_offline.devices where id=device and owner=auth.uid() for update;
  if d.id is null or public.caa_admin_allowed() is not true or not public.offline_active(device)
    then raise insufficient_privilege; end if;
  if operation is null or changes is null or jsonb_typeof(changes)<>'object'
    or changes - 'favorites' - 'rate' <> '{}'::jsonb
    then raise invalid_parameter_value; end if;
  if d.last_change=operation then return; end if;
  select settings into current_settings from public.caa_board_settings where crianca_id=d.patient;
  perform public.save_caa_board_settings(d.patient,coalesce(current_settings,'{}'::jsonb)||changes,expected);
  update comunica_offline.devices set last_change=operation where id=device;
end;
$$;
revoke all on function public.offline_active(uuid),public.offline_enroll(uuid),public.offline_devices(),
 public.offline_revoke(uuid),public.offline_apply(uuid,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.offline_active(uuid) to anon,authenticated;
grant execute on function public.offline_enroll(uuid),public.offline_devices(),public.offline_revoke(uuid),
 public.offline_apply(uuid,uuid,integer,jsonb) to authenticated;
commit;
