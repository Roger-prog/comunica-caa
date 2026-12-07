export async function bootstrap(db){
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text unique,
      raw_user_meta_data jsonb not null default '{}',
      raw_app_meta_data jsonb not null default '{"provider":"email"}',
      email_confirmed_at timestamptz
    );
    create table auth.sessions (
      id uuid primary key, user_id uuid not null references auth.users on delete cascade,
      created_at timestamptz not null default now()
    );
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
    $$;
    create function auth.uid() returns uuid language sql stable as $$
      select (auth.jwt()->>'sub')::uuid
    $$;
    grant usage on schema public, auth to anon, authenticated;

    create schema storage;
    create table storage.buckets (
      id text primary key, name text unique not null, public boolean not null,
      file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      bucket_id text references storage.buckets, name text, metadata jsonb,
      owner_id text, owner uuid references auth.users on delete restrict,
      primary key (bucket_id,name)
    );
    create function storage.allow_any_operation(text[]) returns boolean
    language sql stable as $$
      select coalesce(current_setting('storage.operation', true) = any($1), false)
    $$;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects, storage.buckets to anon, authenticated;
    alter table storage.objects enable row level security;
    alter table storage.buckets enable row level security;
    create policy mock_permissive_storage on storage.objects for all using (true) with check (true);
    create policy mock_permissive_bucket on storage.buckets for all using (true) with check (true);
  `);
}
