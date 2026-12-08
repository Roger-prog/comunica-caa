import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
const PRO = '33333333-3333-4333-8333-333333333333';
const OTHER = '22222222-2222-4222-8222-222222222222';
test('professional patient boards: isolation, cloning and attributed activity', async t => {
 const db = new PGlite(); t.after(() => db.close());
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text,
      encrypted_password text,
      raw_user_meta_data jsonb not null default '{}',
      raw_app_meta_data jsonb not null default '{"provider":"email"}',
      email_confirmed_at timestamptz
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create table auth.sessions (id uuid primary key, user_id uuid not null, created_at timestamptz not null default now());
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
    $$;
    grant usage on schema auth to anon, authenticated;
    create schema storage;
    create table storage.buckets (
      id text primary key, name text unique not null, public boolean not null,
      file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      bucket_id text references storage.buckets, name text, metadata jsonb,
      owner_id text, owner uuid,
      primary key (bucket_id, name)
    );
    create function storage.allow_any_operation(text[]) returns boolean language sql stable as $$
      select false
    $$;
    alter table storage.objects enable row level security;
    alter table storage.buckets enable row level security;
  `);
  const migrations = new URL('../migrations/', import.meta.url);
  for (const entry of (await readdir(migrations)).sort().filter((name) => name.endsWith('.sql'))) {
    await db.exec(await readFile(new URL(entry, migrations), 'utf8'));
  }

 for (const [id, role] of [[PRO,'fonoaudiologo'],[OTHER,'responsavel']]) {
   await db.query('insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values($1,$2,$3,now())', [id, `${id}@example.test`, {role,nome:'Conta',consent:true}]);
   await db.query('insert into auth.sessions(id,user_id) values($1,$1)', [id]);
 }
 async function as(user, sql, args=[]) {
   await db.query("select set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claims',$2,false)", [user ?? '', user ? JSON.stringify({ sub: user, session_id: user }) : '{}']);
   await db.exec(user ? 'set role authenticated' : 'set role anon');
   try { return (await db.query(sql,args)).rows; } finally { await db.exec('reset role'); }
 }
 const create = name => as(PRO,'select * from public.create_caa_professional_patient($1)',[name]);
 await assert.rejects(as(OTHER,'select * from public.create_caa_professional_patient($1)',['Denied']), /permission|denied/i);
 const [source] = await create('Paciente A'); const [target] = await create('Paciente B');
 assert.equal(source.usuario_id, PRO);
 assert.equal((await as(PRO,'select public.has_caa_board_access($1) as allowed',[source.id]))[0].allowed,true);
 assert.equal((await as(OTHER,'select * from public.criancas where id=$1',[source.id])).length,0);
 const [symbol] = (await db.query("insert into caa_custom_symbols(crianca_id,created_by,label,speech_text,categories,arasaac_id) values($1,$2,'Água','Água',array['bebidas'],1) returning *",[source.id,PRO])).rows;
 await db.query('insert into caa_board_settings(crianca_id,settings) values($1,$2)',[source.id,{favorites:[symbol.id],labels:{[symbol.id]:'Beber'},layouts:{home:[symbol.id,null]},historyRecording:false}]);
 const clone = (s=source.id,d=target.id,v=0,u=PRO) => as(u,'select public.duplicate_caa_professional_board($1,$2,$3)',[s,d,v]);
 await assert.rejects(clone(source.id,target.id,0,OTHER),/permission|denied/i);
 await assert.rejects(clone(source.id,target.id,1),/changed/i);
 await clone();
 const [copy] = (await db.query('select * from caa_custom_symbols where crianca_id=$1',[target.id])).rows;
 assert.notEqual(copy.id,symbol.id); assert.equal(copy.arasaac_id,1);
 const [settings] = (await db.query('select * from caa_board_settings where crianca_id=$1',[target.id])).rows;
 assert.deepEqual(settings.settings.favorites,[copy.id]); assert.equal(settings.settings.labels[copy.id],'Beber');
 assert.deepEqual(settings.settings.layouts.home,[copy.id,null]); assert.notEqual(settings.settings.historyRecording,false);
 await assert.rejects(clone(source.id,target.id,1),/empty/i);
 const activity = (patient=target.id,id=copy.id,user=PRO) => as(user,'select public.record_caa_professional_activity($1,$2,$3,$4,$5,$6,$7,$8)',[patient,'symbol_selection',id,'Água','Bebidas','custom',1,'dddddddd-dddd-4ddd-8ddd-dddddddddddd']);
 await assert.rejects(activity(target.id,symbol.id),/symbol/i);
 await assert.rejects(activity(target.id,copy.id,OTHER),/permission|denied/i);
 await activity();
 const [event] = (await db.query('select * from comunicacoes where crianca_id=$1',[target.id])).rows;
 assert.equal(event.usuario_id,PRO); assert.equal(event.author_id,PRO); assert.equal(event.session_id,'dddddddd-dddd-4ddd-8ddd-dddddddddddd');
 await assert.rejects(activity(source.id,symbol.id),/disabled/i);
 const remove = (patient,name,user=PRO) => as(user,'select public.delete_caa_professional_patient($1,$2)',[patient,name]);
 const [extra] = await create('Paciente C');
 await assert.rejects(remove(extra.id,'Paciente C',OTHER),/permission|denied/i);
 await assert.rejects(remove(extra.id,'Outro nome'),/confirm/i);
 await db.query('insert into caa_guardian_members(crianca_id,guardian_id) values($1,$2)',[extra.id,OTHER]);
 await assert.rejects(remove(extra.id,'Paciente C'),/shared/i);
 await db.query('delete from caa_guardian_members where crianca_id=$1',[extra.id]);
 const [owned] = (await db.query("insert into criancas(usuario_id,nome) values($1,'Filho') returning *",[PRO])).rows;
 await assert.rejects(remove(owned.id,'Filho'),/permission|denied/i);
 const [{ count: before }] = (await db.query('select count(*)::int from criancas')).rows;
 await remove(extra.id,'Paciente C');
 assert.equal((await db.query('select count(*)::int from criancas')).rows[0].count, before - 1);
 assert.equal((await db.query('select from criancas where id=$1',[extra.id])).rows.length,0);
 // Even the creating professional must retain an explicitly active board link.
 await db.query('update caa_members set approved_at=null where crianca_id=$1',[target.id]);
 await assert.rejects(activity(),/permission|denied/i);
 await assert.rejects(clone(target.id,source.id,1),/permission|denied/i);
});
