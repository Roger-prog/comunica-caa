-- Private account details are deliberately separate from caa_profiles: care-team
-- policies may expose display names, but must never expose full names/photos.
-- Photos are re-encoded by PhotoEditor and limited to 1 MiB, including server-side
-- MIME, base64 and image-signature checks. No public bucket or permanent URL.
begin;
create table public.caa_personal_profiles (
  user_id uuid primary key references public.caa_profiles(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 160),
  photo_data text,
  constraint caa_personal_photo_valid check (
    photo_data is null or (
      octet_length(photo_data) <= 1398130
      and photo_data ~ '^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$'
      and octet_length(decode(split_part(photo_data, ',', 2), 'base64')) between 8 and 1048576
      and case split_part(photo_data, ';', 1)
        when 'data:image/png' then substring(decode(split_part(photo_data, ',', 2), 'base64') from 1 for 8) = decode('89504e470d0a1a0a', 'hex')
        when 'data:image/jpeg' then substring(decode(split_part(photo_data, ',', 2), 'base64') from 1 for 3) = decode('ffd8ff', 'hex')
        when 'data:image/webp' then substring(decode(split_part(photo_data, ',', 2), 'base64') from 1 for 4) = decode('52494646', 'hex')
          and substring(decode(split_part(photo_data, ',', 2), 'base64') from 9 for 4) = decode('57454250', 'hex')
        else false end
    )
  )
);
alter table public.caa_personal_profiles enable row level security;
revoke all on public.caa_personal_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.caa_personal_profiles to authenticated;
create policy caa_personal_profiles_own on public.caa_personal_profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
commit;
