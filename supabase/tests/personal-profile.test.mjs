import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
test('private account data is isolated, bounded, validated and removed with its owner', async t => {
  const db = new PGlite(); t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create table public.caa_profiles(id uuid primary key);
    insert into public.caa_profiles values('${a}'),('${b}');`);
  const migration = await readFile(new URL('../migrations/025_private_account_profile.sql', import.meta.url), 'utf8');
  await db.exec(migration);
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${a}',false)`);
  await db.query('insert into public.caa_personal_profiles(user_id,full_name,photo_data) values($1,$2,$3)', [a,'Maria Silva','data:image/png;base64,iVBORw0KGgo=']);
  assert.equal((await db.query('select full_name from public.caa_personal_profiles')).rows[0].full_name, 'Maria Silva');
  await assert.rejects(db.query('insert into public.caa_personal_profiles(user_id) values($1)', [b]), /row-level security/);
  await db.exec(`select set_config('request.jwt.claim.sub','${b}',false)`);
  assert.equal((await db.query('select * from public.caa_personal_profiles')).rows.length,0);
  assert.equal((await db.query("update public.caa_personal_profiles set full_name='intrusion' returning user_id")).rows.length,0);
  assert.equal((await db.query('delete from public.caa_personal_profiles returning user_id')).rows.length,0);
  await db.exec(`select set_config('request.jwt.claim.sub','${a}',false)`);
  for (const photo of ['data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,%%%=', 'data:image/png;base64,YWJj', 'https://external.test/photo', 'data:image/png;base64,' + 'A'.repeat(1398104)]) {
    await assert.rejects(db.query('update public.caa_personal_profiles set photo_data=$1', [photo]));
  }
  await db.exec('reset role; set role anon');
  await assert.rejects(db.query('select * from public.caa_personal_profiles'), /permission denied/);
  await db.exec(`reset role; delete from public.caa_profiles where id='${a}'`);
  assert.equal((await db.query('select * from public.caa_personal_profiles')).rows.length,0);
});
