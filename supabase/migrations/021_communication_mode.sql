begin;
set local lock_timeout = '5s';
create schema mode_private;
revoke all on schema mode_private from public, anon, authenticated;

create table mode_private.accounts (
  uid uuid primary key references auth.users on delete cascade,
  password_hash text, changed_at timestamptz,
  sent_at timestamptz, recovery_session uuid, challenge text, digest text,
  attempts integer not null default 0, expires_at timestamptz, reset_digest text
);
create table mode_private.sessions (
  sid uuid primary key references auth.sessions on delete cascade,
  uid uuid not null references mode_private.accounts on delete cascade,
  locked boolean not null, authorized_at timestamptz
);
create table mode_private.limits (
  scope text primary key, started timestamptz not null, hits integer not null
);
create index on mode_private.limits(started);
create function mode_private.consume(k text, maximum integer, duration interval)
returns boolean language plpgsql set search_path='' as $$
declare n integer;
begin
  insert into mode_private.limits as l values (k,now(),1)
  on conflict(scope) do update set
    hits=case when l.started+duration<=now() then 1 else l.hits+1 end,
    started=case when l.started+duration<=now() then now() else l.started end
  returning hits into n;
  return n<=maximum;
end $$;

-- An explicit lock always wins, even if the original sign-in was very recent.
-- A new login or successful exit grants 30 minutes once protection is configured.
create function mode_private.allowed(u uuid,s uuid) returns boolean
language sql stable set search_path='' as $$
  select exists (
    select from auth.sessions t
    left join mode_private.accounts a on a.uid=t.user_id
    left join mode_private.sessions m on m.sid=t.id and m.uid=t.user_id
    where t.id=s and t.user_id=u and not coalesce(m.locked,false)
      and (a.password_hash is null or
        greatest(t.created_at,m.authorized_at)>=greatest(a.changed_at,now()-interval '30 minutes'))
  )
$$;
create function public.caa_admin_allowed() returns boolean
language sql stable security definer set search_path='' as $$
  select mode_private.allowed(auth.uid(),(auth.jwt()->>'session_id')::uuid)
$$;
revoke all on function public.caa_admin_allowed() from public,anon;
grant execute on function public.caa_admin_allowed() to authenticated;

-- Only the trusted API can supply u and s, after verifying the JWT with Auth.
-- Serialize account transitions. Return failures instead of raising so counters commit.
create function public.caa_mode_service(u uuid,s uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  op text:=p->>'action';
  a mode_private.accounts;
  has_login boolean;
  is_locked boolean;
begin
  select coalesce(length(x.encrypted_password)>0,false) into has_login
    from auth.users x join auth.sessions t on t.user_id=x.id
    where x.id=u and t.id=s and x.email_confirmed_at is not null
      and (p->>'email' is null or p->>'email'=x.email);
  if not found then return '{"error":"session"}'; end if;
  insert into mode_private.accounts(uid) values(u) on conflict do nothing;
  select * into a from mode_private.accounts where uid=u for update;
  select coalesce((select locked from mode_private.sessions where sid=s),false) into is_locked;
  if op<>'status' and not comunica_react_private.account_has_role(u,'responsavel') then
    return '{"error":"session"}';
  end if;

  if op in ('prepare','send','verify') then
    delete from mode_private.limits where started<now()-interval '1 day';
    if not mode_private.consume('network:'||(p->>'origin'),120,interval '1 hour')
       or not mode_private.consume('account:'||u,20,interval '10 minutes') then
      return '{"error":"rate"}';
    end if;
  end if;
  if op='prepare' then
    if not mode_private.consume('password:'||u,8,interval '5 minutes') then return '{"error":"rate"}'; end if;
    if p->>'purpose'='setup' and a.password_hash is not null then return '{"error":"stale"}'; end if;
    if p->>'purpose'='reset' and (a.reset_digest is null or a.reset_digest is distinct from p->>'grant'
      or a.recovery_session is distinct from s or a.expires_at<=now()) then return '{"error":"grant"}'; end if;
    return jsonb_build_object('hash',a.password_hash,'hasLogin',has_login);
  elsif op='send' then
    if a.password_hash is null then return '{"error":"stale"}'; end if;
    if a.sent_at>now()-interval '60 seconds' or
       not mode_private.consume('mail:'||u,5,interval '1 hour') then return '{"error":"rate"}'; end if;
    update mode_private.accounts set sent_at=now(), recovery_session=s, challenge=p->>'challenge',
      digest=p->>'digest', attempts=0, expires_at=now()+interval '10 minutes', reset_digest=null where uid=u;
    return '{}';
  elsif op='cancel_send' then
    update mode_private.accounts set digest=null where uid=u and challenge=p->>'challenge';
    return '{}';
  elsif op='verify' then
    if a.digest is null or a.challenge is distinct from p->>'challenge' or a.recovery_session is distinct from s
       or a.attempts>=5 or a.expires_at<=now() then return '{"error":"code"}'; end if;
    if a.digest is distinct from p->>'digest' then
      update mode_private.accounts set attempts=attempts+1 where uid=u;
      return '{"error":"code"}';
    end if;
    update mode_private.accounts set digest=null,reset_digest=p->>'grant',expires_at=now()+interval '5 minutes' where uid=u;
    return '{}';
  elsif op in ('setup','reset') then
    if op='setup' and a.password_hash is not null then return '{"error":"stale"}'; end if;
    if op='reset' and (a.reset_digest is null or a.reset_digest is distinct from p->>'grant'
      or a.recovery_session is distinct from s or a.expires_at<=now()) then return '{"error":"grant"}'; end if;
    if nullif(p->>'hash','') is null then return '{"error":"password"}'; end if;
    update mode_private.accounts set password_hash=p->>'hash',changed_at=clock_timestamp(),
      challenge=null,digest=null,reset_digest=null,expires_at=null,recovery_session=null where uid=u;
  elsif op in ('enter','exit') then
    if a.password_hash is null or a.password_hash is distinct from p->>'expected'
       or (op='enter' and is_locked) then return '{"error":"stale"}'; end if;
  elsif op is distinct from 'status' then return '{"error":"invalid"}';
  end if;
  if op in ('setup','enter','exit') then
    insert into mode_private.sessions(sid,uid,locked,authorized_at)
      values(s,u,op<>'exit',case when op='exit' then clock_timestamp() end)
    on conflict(sid) do update set locked=excluded.locked,authorized_at=excluded.authorized_at;
  end if;
  return jsonb_build_object('configured',exists(select from mode_private.accounts where uid=u and password_hash is not null),
    'locked',not mode_private.allowed(u,s));
end $$;
revoke all on function public.caa_mode_service(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.caa_mode_service(uuid,uuid,jsonb) to service_role;

-- Restrictive policies supplement existing tenant and role checks.
create policy mode_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id<>'caa-symbol-images' or (select public.caa_admin_allowed()));
create policy mode_update on storage.objects as restrictive for update to authenticated
  using (bucket_id<>'caa-symbol-images' or (select public.caa_admin_allowed()))
  with check (bucket_id<>'caa-symbol-images' or (select public.caa_admin_allowed()));
create policy mode_delete on storage.objects as restrictive for delete to authenticated
  using (bucket_id<>'caa-symbol-images' or (select public.caa_admin_allowed()));

-- Row triggers also cover writes via SECURITY DEFINER RPCs that bypass RLS.
-- Auth provisioning and maintenance have no end-user JWT. Account deletion
-- checks the parent before cascading, while its session still exists.
create function mode_private.guard_write() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null and not public.caa_admin_allowed()
    and not (pg_trigger_depth()>1 and tg_op='DELETE' and not exists(select from auth.users where id=auth.uid()))
  then raise exception 'Autorização administrativa necessária' using errcode='42501'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger mode_delete before delete on auth.users for each row execute function mode_private.guard_write();
do $$
declare target text;
begin
  foreach target in array array[
    'public.criancas','public.caa_profiles','public.caa_members','public.caa_invitations',
    'public.caa_guardian_members','public.caa_board_settings','public.caa_custom_symbols','public.caa_catalog_overrides',
    'comunica_links_private.guardian_invitations','comunica_board_private.symbol_images',
    'comunica_react_private.account_roles','comunica_react_private.professional_requests',
    'comunica_react_private.account_deletion_reviews','comunica_pronunciation_private.settings',
    'comunica_pronunciation_private.professional_access','comunica_pronunciation_private.notes',
    'comunica_pronunciation_private.recordings'
  ] loop
    execute format('create trigger mode_write before insert or update or delete on %s for each row execute function mode_private.guard_write()',target);
    if target like 'public.%' then
      execute format('create policy mode_insert on %s as restrictive for insert to authenticated with check ((select public.caa_admin_allowed()))',target);
      execute format('create policy mode_update on %s as restrictive for update to authenticated using ((select public.caa_admin_allowed()))',target);
      execute format('create policy mode_delete on %s as restrictive for delete to authenticated using ((select public.caa_admin_allowed()))',target);
    end if;
  end loop;
end $$;
notify pgrst,'reload schema';
commit;
