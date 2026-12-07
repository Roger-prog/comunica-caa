import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const OWNER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const PROFESSIONAL = '33333333-3333-4333-8333-333333333333';
const CO_GUARDIAN = '44444444-4444-4444-8444-444444444444';
const OTHER_PROFESSIONAL = '55555555-5555-4555-8555-555555555555';
const PATIENT = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_PATIENT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CLIP = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const OTHER_CLIP = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const fixtureClip = Buffer.from('1a45dfa30001020304050607', 'hex').toString('base64');

test('private pronunciation clips and server-side history filtering', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text,
      raw_user_meta_data jsonb not null default '{}',
      raw_app_meta_data jsonb not null default '{"provider":"email"}',
      email_confirmed_at timestamptz
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create table auth.sessions (id uuid primary key, user_id uuid not null, created_at timestamptz not null default now());
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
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
  for (const entry of (await readdir(migrations)).sort().filter((name) => name <= '015_activity_sessions.sql')) {
    await db.exec(await readFile(new URL(entry, migrations), 'utf8'));
  }

  for (const [id, role, email] of [
    [OWNER, 'responsavel', 'owner@example.test'],
    [OTHER, 'responsavel', 'other@example.test'],
    [CO_GUARDIAN, 'responsavel', 'guardian@example.test'],
    [PROFESSIONAL, 'fonoaudiologo', 'professional@example.test'],
    [OTHER_PROFESSIONAL, 'fonoaudiologo', 'other-professional@example.test'],
  ]) {
    await db.query('insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values($1,$2,$3,now())',
      [id, email, { role, nome: 'Conta fictícia', consent: true }]);
  }
  await db.query('insert into public.criancas(id,usuario_id,nome) values($1,$2,$3),($4,$5,$6)',
    [PATIENT, OWNER, 'Paciente A', OTHER_PATIENT, OTHER, 'Paciente B']);
  await db.query('insert into public.caa_members(crianca_id,professional_id) values($1,$2)', [PATIENT, PROFESSIONAL]);
  await db.query('insert into public.caa_guardian_members(crianca_id,guardian_id) values($1,$2)', [PATIENT, CO_GUARDIAN]);

  await t.test('migrates existing recording observations with the same author, audio and text', async () => {
    await db.query(`insert into comunica_pronunciation_private.recordings
      (id, crianca_id, captured_by, practice, mime_type, audio, created_at, expires_at)
      values ($1, $2, $3, 'Água', 'audio/webm', decode($4, 'base64'), now(), now() + interval '1 day')`,
    [CLIP, PATIENT, OWNER, fixtureClip]);
    const [previous] = (await db.query(`insert into comunica_pronunciation_private.notes
      (recording_id, author_id, observation) values ($1, $2, 'Observação existente') returning *`,
    [CLIP, PROFESSIONAL])).rows;
    await db.exec(await readFile(new URL('016_professional_observations.sql', migrations), 'utf8'));
    const [migrated] = (await db.query('select * from comunica_pronunciation_private.notes where id=$1', [previous.id])).rows;
    assert.deepEqual(migrated, { ...previous, crianca_id: PATIENT, created_at: previous.updated_at });
    await db.query('delete from comunica_pronunciation_private.recordings where id=$1', [CLIP]);
  });
  for (const entry of ['017_private_media_access.sql', '018_observation_period_and_recording.sql', '019_professional_verification_status.sql', '020_professional_reporting.sql', '027_activity_by_hour.sql']) {
    await db.exec(await readFile(new URL(entry, migrations), 'utf8'));
  }

  async function as(id, sql, args = []) {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id ?? '']);
    await db.exec(id ? 'set role authenticated' : 'set role anon');
    try {
      return (await db.query(sql, args)).rows;
    } finally {
      await db.exec('reset role');
    }
  }
  const save = (user, id, authorized = true, content = fixtureClip, patient = PATIENT) => as(user,
    'select public.save_caa_pronunciation($1,$2,$3,$4,$5,$6) as id', [patient, id, '  Água  ', 'audio/webm', content, authorized]);
  const settings = (user) => as(user, 'select * from public.get_caa_pronunciation_settings($1)', [PATIENT]);
  const list = (user) => as(user, 'select * from public.list_caa_pronunciation($1,null,null)', [PATIENT]);
  const read = (user, id = CLIP) => as(user, 'select * from public.get_caa_pronunciation_audio($1)', [id]);
  const allow = (user, listen, annotate) => as(user, 'select public.set_caa_pronunciation_access($1,$2,$3,$4)',
    [PATIENT, PROFESSIONAL, listen, annotate]);
  const note = (user, value) => as(user, 'select public.save_caa_pronunciation_note($1,$2)', [CLIP, value]);
  const remove = (user, id = CLIP) => as(user, 'select public.delete_caa_pronunciation($1)', [id]);
  const retention = (user, days) => as(user, 'select public.set_caa_pronunciation_retention($1,$2)', [PATIENT, days]);
  const denied = (promise) => assert.rejects(promise, { code: '42501' });

  await t.test('recording requires consent and authorization while storing only valid clipped audio', async () => {
    assert.deepEqual(await settings(OWNER), [{ can_read: true, can_record: true, can_manage: true, retention_days: 90 }]);
    await denied(save(OWNER, CLIP, false));
    await denied(save(CO_GUARDIAN, CLIP));
    await denied(save(OTHER, CLIP));
    await denied(save(PROFESSIONAL, CLIP));
    await denied(save(null, CLIP));
    await assert.rejects(save(OWNER, CLIP, true, 'QUFBQUFBQUFBQUFB'), { code: '22023' });
    assert.deepEqual(await save(OWNER, CLIP), [{ id: CLIP }]);
    assert.deepEqual(await save(OWNER, CLIP), [{ id: CLIP }]);
    const [row] = await list(OWNER);
    assert.equal(row.practice, 'Água');
    assert.equal(row.can_delete, true);
    assert.equal(Object.hasOwn(row, 'audio'), false);
    assert.deepEqual(await read(OWNER), [{ mime_type: 'audio/webm', audio_base64: fixtureClip }]);
    assert.deepEqual(await read(CO_GUARDIAN), await read(OWNER));
    await denied(read(OTHER));
    await denied(as(OWNER, 'select audio from comunica_pronunciation_private.recordings'));
  });

  await t.test('professional linking, playback, observations, and immediate revocation are independent permissions', async () => {
    await denied(allow(OWNER, true, false));
    await db.query('update public.caa_members set approved_at = now() where crianca_id=$1 and professional_id=$2',
      [PATIENT, PROFESSIONAL]);
    await denied(read(PROFESSIONAL));
    await denied(allow(CO_GUARDIAN, true, false));
    await allow(OWNER, true, false);
    assert.deepEqual(await read(PROFESSIONAL), await read(OWNER));
    await denied(note(PROFESSIONAL, 'Acompanhamento'));
    await allow(OWNER, true, true);
    await note(PROFESSIONAL, 'Primeira observação');
    await note(PROFESSIONAL, 'Observação atualizada');
    const rows = await as(OWNER, 'select * from public.list_caa_pronunciation_notes($1)', [CLIP]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].observation, 'Observação atualizada');
    await denied(remove(PROFESSIONAL));
    await db.query('delete from public.caa_members where crianca_id=$1 and professional_id=$2', [PATIENT, PROFESSIONAL]);
    await denied(read(PROFESSIONAL));
    await denied(note(PROFESSIONAL, 'Sem vínculo'));
    assert.equal((await as(OWNER, 'select * from public.list_caa_pronunciation_notes($1)', [CLIP])).length, 1);
  });

  await t.test('co-guardian revocation, manual removal, and retention remove access and expire stored content', async () => {
    await db.query('update public.caa_guardian_members set can_edit = true where crianca_id=$1 and guardian_id=$2',
      [PATIENT, CO_GUARDIAN]);
    await save(CO_GUARDIAN, OTHER_CLIP);
    await denied(remove(CO_GUARDIAN, CLIP));
    await denied(retention(CO_GUARDIAN, 30));
    await remove(CO_GUARDIAN, OTHER_CLIP);
    await denied(read(OWNER, OTHER_CLIP));
    await db.query('delete from public.caa_guardian_members where crianca_id=$1 and guardian_id=$2', [PATIENT, CO_GUARDIAN]);
    await denied(read(CO_GUARDIAN));
    await db.query(`update comunica_pronunciation_private.recordings
      set created_at = now() - interval '40 days', expires_at = now() + interval '50 days' where id=$1`, [CLIP]);
    await retention(OWNER, 30);
    assert.deepEqual(await list(OWNER), []);
    assert.equal((await db.query('select * from comunica_pronunciation_private.notes')).rows.length, 0);
    await save(OWNER, OTHER_CLIP);
    await db.query(`update comunica_pronunciation_private.recordings
      set created_at = now() - interval '31 days', expires_at = now() - interval '1 day' where id=$1`, [OTHER_CLIP]);
    await denied(read(OWNER, OTHER_CLIP));
    await db.exec('select comunica_pronunciation_private.purge_expired()');
    assert.equal((await db.query('select * from comunica_pronunciation_private.recordings')).rows.length, 0);
  });

  await t.test('history filters using local midnight, normalized search, event type and stable cursor ordering', async () => {
    await db.query(`
      insert into public.comunicacoes (crianca_id, usuario_id, event_type, rotulo, created_at)
      select $1,$2,'message_playback','Eu quero Água', value::timestamptz
      from unnest(array['2024-10-15 02:59:59+00','2024-10-15 03:00:00+00','2024-10-16 03:00:00+00']) as entries(value);
    `, [PATIENT, OWNER]);
    await db.query(`
      insert into public.comunicacoes (crianca_id, usuario_id, event_type, rotulo, created_at)
      select $1,$2,'message_playback','Registros para paginar','2024-10-15 11:00:00+00'
      from generate_series(1, 110);
    `, [PATIENT, OWNER]);
    const history = (id, args) => as(id, 'select * from public.query_caa_history($1,$2,$3,$4,$5,$6,$7)', args);
    const range = [PATIENT, '2024-10-15', '2024-10-15'];
    const search = [...range, 'message_playback', 'quero agua', null, null];
    const found = await history(OWNER, search);
    assert.equal(found.length, 1);
    assert.equal(found[0].created_at.toISOString(), '2024-10-15T03:00:00.000Z');
    assert.deepEqual(await history(OTHER, search), []);
    await denied(history(null, search));
    assert.deepEqual(await history(OWNER, [...range, 'symbol_selection', 'quero agua', null, null]), []);
    const page = await history(OWNER, [...range, null, 'paginar', null, null]);
    assert.equal(page.length, 101);
    const last = page[99];
    const next = await history(OWNER, [...range, null, 'paginar', last.created_at, last.id]);
    assert.equal(next.length, 10);
    assert.equal(next[0].id, page.at(-1).id);
  });

  await t.test('aggregates all events in a range, including co-guardian access and repeated messages', async () => {
    await db.query('insert into public.caa_guardian_members(crianca_id,guardian_id) values($1,$2)', [PATIENT, CO_GUARDIAN]);
    await db.query(`
      insert into public.comunicacoes (crianca_id, usuario_id, event_type, rotulo, created_at, session_id)
      select $1,$2,'message_playback','Eu quero Água','2024-10-18 03:00:00+00',$3 from generate_series(1, 4);
    `, [PATIENT, OWNER, CLIP]);
    await db.query(`
      insert into public.comunicacoes (crianca_id, usuario_id, event_type, rotulo, pictograma_id,
        categoria, symbol_source, created_at)
      select $1,$2,'symbol_selection','Água','agua','Comida','custom','2024-10-18 12:00:00+00'
      from generate_series(1, 10001);
    `, [PATIENT, OWNER]);
    await db.query(`
      insert into public.comunicacoes (crianca_id, usuario_id, event_type, rotulo, pictograma_id,
        categoria, symbol_source, created_at) values
        ($1,$2,'symbol_selection','Água','agua','Necessidades','catalog','2024-10-18 15:00:00+00'),
        ($1,$2,'symbol_selection','Dia seguinte','outro','Necessidades','catalog','2024-10-19 03:00:00+00'),
        ($3,$4,'symbol_selection','Outro paciente','outro','Necessidades','catalog','2024-10-18 15:00:00+00')
    `, [PATIENT, OWNER, OTHER_PATIENT, OTHER]);
    const stats = (user) => as(user, 'select public.summarize_caa_activity($1,$2,$2) as stats', [PATIENT, '2024-10-18']);
    const [{ stats: result }] = await stats(OWNER);
    assert.equal(result.selections, 10002);
    assert.equal(result.messages, 4);
    assert.equal(result.symbols, 2);
    assert.equal(result.categories, 2);
    assert.equal(result.daysWithRecords, 1);
    assert.deepEqual(result.days, [{ day: '2024-10-18', selections: 10002, messages: 4 }]);
    assert.deepEqual(result.top[0], { id: 'custom:agua', label: 'Água', count: 10001, custom: true });
    assert.equal(result.hours.reduce((sum, [, count]) => sum + count, 0), 10002);
    assert.deepEqual(result.words.find((word) => word.id === 'catalog:agua'),
      { id: 'catalog:agua', label: 'Água', count: 1, custom: false, hours: [[12, 1]] });
    assert.deepEqual(await stats(CO_GUARDIAN), await stats(OWNER));
    const [{ stats: restricted }] = await stats(OTHER);
    assert.equal(restricted.selections + restricted.messages, 0);
    await denied(stats(null));
    const history = await as(CO_GUARDIAN, 'select * from public.query_caa_history($1,$2,$2,$3,null,null,null)',
      [PATIENT, '2024-10-18', 'message_playback']);
    assert.equal(history.length, 4);
    assert.ok(history.every((row) => row.session_id === CLIP));
  });

  await t.test('includes legacy-only days without counting them as confirmed selections and filters old events', async () => {
    await db.query(`insert into public.comunicacoes (crianca_id,usuario_id,event_type,rotulo,pictograma_id,categoria,created_at)
      values($1,$2,'legacy_symbol','Evento sem tipo','old-symbol','Necessidades','2024-10-20 12:00:00+00')`, [PATIENT, OWNER]);
    const [{ stats }] = await as(OWNER, 'select public.summarize_caa_activity($1,$2,$3) as stats', [PATIENT, '2024-10-18', '2024-10-20']);
    assert.equal(stats.daysWithRecords, 3);
    assert.equal(stats.legacy, 1);
    assert.equal(stats.selections, 10003);
    assert.equal(stats.days.length, 2);
    const rows = await as(OWNER, `select rotulo from public.query_caa_history($1,$2,$3,'legacy_symbol',null,null,null)`, [PATIENT, '2024-10-18', '2024-10-20']);
    assert.deepEqual(rows, [{ rotulo: 'Evento sem tipo' }]);
  });

  await t.test('lists, edits and deletes patient notes only with the corresponding live links', async () => {
    await db.query(`insert into public.caa_members(crianca_id,professional_id,approved_at)
      values($1,$2,now()),($1,$3,now())`, [PATIENT, PROFESSIONAL, OTHER_PROFESSIONAL]);
    const observations = async (user, patient = PATIENT) => (await as(
      user, 'select public.list_caa_patient_observations($1,null,null) as result', [patient],
    ))[0].result;
    const write = (user, id, text, patient = PATIENT) => as(
      user, 'select public.save_caa_patient_observation($1,$2,$3)', [patient, id, text],
    );
    const deleteNote = (user, id, patient = PATIENT) => as(
      user, 'select public.delete_caa_patient_observation($1,$2)', [patient, id],
    );
    await denied(observations(null));
    await denied(observations(OTHER));
    await denied(observations(PROFESSIONAL, OTHER_PATIENT));
    await denied(as(OWNER, 'select * from comunica_pronunciation_private.notes'));
    await denied(write(OWNER, null, 'Responsável não escreve nota profissional'));
    await denied(write(PROFESSIONAL, null, 'Outro paciente', OTHER_PATIENT));
    await write(PROFESSIONAL, null, 'Acompanhamento pela prancha');
    const { items, can_write: canWrite } = await observations(PROFESSIONAL);
    const [boardNote] = items;
    assert.equal(canWrite, true);
    assert.equal(boardNote.can_edit, true);
    assert.equal(boardNote.patient_name, 'Paciente A');
    assert.equal(boardNote.recording_practice, null);
    assert.equal(boardNote.created_at, boardNote.updated_at);
    assert.equal((await observations(OWNER)).items[0].can_edit, false);
    assert.equal((await observations(CO_GUARDIAN)).items[0].can_edit, false);
    assert.equal((await observations(OTHER_PROFESSIONAL)).items[0].can_edit, false);
    await denied(write(OTHER_PROFESSIONAL, boardNote.id, 'Sobrescrever autor'));
    await denied(deleteNote(OTHER_PROFESSIONAL, boardNote.id));
    await write(PROFESSIONAL, boardNote.id, 'Observação revisada');
    assert.equal((await observations(OWNER)).items[0].observation, 'Observação revisada');

    await save(OWNER, CLIP);
    await allow(OWNER, true, true);
    await note(PROFESSIONAL, 'Acompanhamento pelo áudio');
    const audio = (await observations(OWNER)).items.find((item) => item.recording_practice === 'Água');
    assert.ok(audio?.recording_created_at);
    assert.ok(!(await observations(OTHER_PROFESSIONAL)).items.some((item) => item.id === audio.id));
    await allow(OWNER, true, false);
    assert.equal((await observations(PROFESSIONAL)).items.find((item) => item.id === audio.id).can_edit, false);
    await denied(write(PROFESSIONAL, audio.id, 'Edição sem permissão para voz'));
    await denied(deleteNote(PROFESSIONAL, audio.id));
    await allow(OWNER, true, true);
    await deleteNote(PROFESSIONAL, audio.id);
    assert.equal((await observations(OWNER)).items.length, 1);
    assert.ok((await read(OWNER)).length);
    await db.query('delete from public.caa_members where crianca_id=$1 and professional_id=$2', [PATIENT, PROFESSIONAL]);
    await denied(observations(PROFESSIONAL));
    await denied(deleteNote(PROFESSIONAL, boardNote.id));
    assert.equal((await observations(OWNER)).items[0].observation, 'Observação revisada');
  });

  await t.test('filters notes at Brasília date boundaries and rechecks optional recording links', async () => {
    await db.query('insert into public.caa_members(crianca_id,professional_id,approved_at) values($1,$2,now())',
      [PATIENT, PROFESSIONAL]);
    await db.query("update public.caa_profiles set professional_category='Fonoaudiólogo' where id=$1", [PROFESSIONAL]);
    await db.query(`
      insert into comunica_pronunciation_private.notes (crianca_id, author_id, observation, created_at)
      values ($1,$2,'Antes','2026-11-02T02:59:59Z'), ($1,$2,'Dentro','2026-11-02T03:00:00Z'),
        ($1,$2,'Fim incluído','2026-11-03T02:59:59Z'), ($1,$2,'Depois','2026-11-03T03:00:00Z')
    `, [PATIENT, PROFESSIONAL]);
    const filtered = async (user, {
      period = ['2026-11-02', '2026-11-02'], snapshot = null, limit = 50, cursor = [null, null], patient = PATIENT,
    } = {}) => (await as(user,
      'select public.list_caa_patient_observations($1,$2,$3,$4,$5,$6,$7) as result',
      [patient, ...cursor, ...period, snapshot, limit],
    ))[0].result;
    const write = (user, id, clip) => as(user,
      'select public.save_caa_patient_observation($1,$2,$3,$4)', [PATIENT, id, 'Observação com vínculo', clip],
    );
    const outsideDate = await filtered(PROFESSIONAL, { period: ['2026-11-03', '2026-11-03'] });
    assert.equal(outsideDate.items[0].observation, 'Depois');
    const first = await filtered(PROFESSIONAL, { limit: 1 });
    assert.deepEqual(first.items.map((entry) => entry.observation), ['Fim incluído', 'Dentro']);
    const [last, inside] = first.items;
    assert.equal(inside.patient_id, PATIENT);
    assert.equal(inside.patient_name, 'Paciente A');
    assert.equal(inside.author_category, 'Fonoaudiólogo');
    const next = await filtered(PROFESSIONAL, { limit: 1, snapshot: first.snapshot, cursor: [last.created_at, last.id] });
    assert.deepEqual(next.items.map((entry) => entry.id), [inside.id]);
    await assert.rejects(filtered(PROFESSIONAL, { period: ['2026-11-03', '2026-11-02'] }), { code: '22023' });
    await denied(filtered(PROFESSIONAL, { patient: OTHER_PATIENT }));
    await denied(filtered(null));

    assert.equal(first.can_attach, false);
    await save(OTHER, OTHER_CLIP, true, fixtureClip, OTHER_PATIENT);
    await denied(write(PROFESSIONAL, inside.id, CLIP));
    await allow(OWNER, true, true);
    await denied(write(PROFESSIONAL, inside.id, OTHER_CLIP));
    await write(PROFESSIONAL, inside.id, CLIP);
    await assert.rejects(write(PROFESSIONAL, null, CLIP), { code: '23505' });
    const attached = (await filtered(PROFESSIONAL)).items.find((entry) => entry.id === inside.id);
    assert.equal(attached.recording_id, CLIP);
    assert.equal(attached.recording_practice, 'Água');
    assert.ok(attached.recording_created_at);
    assert.equal(Object.hasOwn(attached, 'audio'), false);
    const authorizedProbe = await filtered(PROFESSIONAL, { limit: 0 });
    assert.equal(authorizedProbe.can_read_recordings, true);
    assert.deepEqual(authorizedProbe.items, []);
    const verify = async (user, note = attached) => (await as(user,
      'select public.verify_caa_report_observations($1,$2,$3) as allowed',
      [PATIENT, [note.id], [note.updated_at]],
    ))[0].allowed;
    assert.equal(await verify(PROFESSIONAL), true);
    await denied(verify(OWNER));
    await allow(OWNER, false, false);
    const restricted = await filtered(PROFESSIONAL);
    assert.equal(restricted.can_read_recordings, false);
    assert.equal(restricted.can_attach, false);
    assert.ok(!restricted.items.some((entry) => entry.id === inside.id));
    assert.equal(await verify(PROFESSIONAL), false);
    await denied(write(PROFESSIONAL, inside.id, null));
    await allow(OWNER, true, true);
    await write(PROFESSIONAL, inside.id, null);
    const detached = (await filtered(PROFESSIONAL)).items.find((entry) => entry.id === inside.id);
    assert.equal(detached.recording_id, null);
    assert.equal(await verify(PROFESSIONAL), false);
    assert.equal(await verify(PROFESSIONAL, detached), true);
    assert.deepEqual((await filtered(PROFESSIONAL, { snapshot: '2026-11-01T03:00:00Z' })).items, []);
    await db.query('delete from public.caa_members where crianca_id=$1 and professional_id=$2', [PATIENT, PROFESSIONAL]);
    await denied(filtered(PROFESSIONAL, { limit: 0 }));
    await denied(write(PROFESSIONAL, inside.id, null));
  });
});
