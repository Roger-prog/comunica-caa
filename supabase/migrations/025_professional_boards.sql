-- Individualized patient boards created and used by confirmed professionals.
begin;
set local lock_timeout = '5s';

alter table public.comunicacoes
  add column author_id uuid references public.caa_profiles(id) on delete set null;

create function comunica_board_private.remap_board_settings(
  p_settings jsonb,
  p_id_map jsonb,
  p_excluded_ids text[]
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_result jsonb := coalesce(p_settings, '{}'::jsonb) - 'historyRecording';
  v_key text;
  v_obj jsonb;
  v_mapped_obj jsonb;
  v_entry record;
  v_arr jsonb;
begin
  if jsonb_typeof(v_result) is distinct from 'object' then
    return '{}'::jsonb;
  end if;

  foreach v_key in array array['favorites', 'hidden', 'activities', 'homeSymbols'] loop
    if jsonb_typeof(v_result -> v_key) = 'array' then
      select coalesce(jsonb_agg(
        case when elem is null then 'null'::jsonb else to_jsonb(coalesce(p_id_map ->> elem, elem)) end
        order by ord
      ), '[]'::jsonb)
        into v_arr
        from jsonb_array_elements_text(v_result -> v_key) with ordinality as t(elem, ord)
        where elem is null or not (elem = any(coalesce(p_excluded_ids, '{}'::text[])));
      v_result := jsonb_set(v_result, array[v_key], v_arr);
    end if;
  end loop;

  foreach v_key in array array['labels', 'speech', 'colors'] loop
    v_obj := v_result -> v_key;
    if jsonb_typeof(v_obj) = 'object' then
      v_mapped_obj := '{}'::jsonb;
      for v_entry in select key, value from jsonb_each(v_obj) loop
        continue when v_entry.key = any(coalesce(p_excluded_ids, '{}'::text[]));
        v_mapped_obj := jsonb_set(
          v_mapped_obj,
          array[coalesce(p_id_map ->> v_entry.key, v_entry.key)],
          v_entry.value
        );
      end loop;
      v_result := jsonb_set(v_result, array[v_key], v_mapped_obj);
    end if;
  end loop;

  foreach v_key in array array['symbolOrder', 'layouts', 'memberships', 'contexts'] loop
    v_obj := v_result -> v_key;
    if jsonb_typeof(v_obj) = 'object' then
      v_mapped_obj := '{}'::jsonb;
      for v_entry in select key, value from jsonb_each(v_obj) loop
        if v_key in ('memberships', 'contexts') and v_entry.key = any(coalesce(p_excluded_ids, '{}'::text[])) then
          continue;
        end if;
        if jsonb_typeof(v_entry.value) = 'array' then
          select coalesce(jsonb_agg(
            case when elem is null then 'null'::jsonb else to_jsonb(coalesce(p_id_map ->> elem, elem)) end
            order by ord
          ), '[]'::jsonb)
            into v_arr
            from jsonb_array_elements_text(v_entry.value) with ordinality as t(elem, ord)
            where elem is null or not (elem = any(coalesce(p_excluded_ids, '{}'::text[])));
          v_mapped_obj := jsonb_set(
            v_mapped_obj,
            array[case when v_key in ('memberships', 'contexts') then coalesce(p_id_map ->> v_entry.key, v_entry.key) else v_entry.key end],
            v_arr
          );
        elsif v_entry.value = 'null'::jsonb then
          v_mapped_obj := jsonb_set(v_mapped_obj, array[v_entry.key], 'null'::jsonb);
        end if;
      end loop;
      v_result := jsonb_set(v_result, array[v_key], v_mapped_obj);
    end if;
  end loop;

  return v_result;
end;
$$;

create function public.create_caa_professional_patient(p_nome text)
returns setof public.criancas
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := pg_catalog.btrim(p_nome);
  v_child public.criancas;
begin
  if v_uid is null or not comunica_react_private.has_role('fonoaudiologo')
    or public.caa_admin_allowed() is distinct from true then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;
  if v_name is null or pg_catalog.char_length(v_name) not between 1 and 80 then
    raise invalid_parameter_value using message = 'Choose a valid patient name.';
  end if;

  insert into public.criancas (usuario_id, nome)
    values (v_uid, v_name)
    returning * into v_child;
  insert into public.caa_members (crianca_id, professional_id, board_access, approved_at)
    values (v_child.id, v_uid, true, pg_catalog.clock_timestamp());
  return next v_child;
end;
$$;

create function public.duplicate_caa_professional_board(
  p_source_id uuid,
  p_target_id uuid,
  p_expected_version integer
)
returns setof public.caa_board_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_target_version integer;
  v_source_settings jsonb;
  v_id_map jsonb := '{}'::jsonb;
  v_excluded_ids text[] := '{}'::text[];
  v_sym public.caa_custom_symbols;
  v_new_id uuid;
  v_cloned_settings jsonb;
begin
  if v_uid is null or not comunica_react_private.has_role('fonoaudiologo')
    or public.caa_admin_allowed() is distinct from true then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;
  if p_source_id is null or p_target_id is null or p_source_id = p_target_id then
    raise invalid_parameter_value using message = 'Select distinct source and target patients.';
  end if;
  if not (
    comunica_links_private.is_member(p_source_id)
    and comunica_board_private.can_view(p_source_id)
    and comunica_links_private.is_member(p_target_id)
    and comunica_board_private.can_view(p_target_id)
  ) then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;

  perform comunica_board_private.lock_board(p_target_id);
  perform 1 from public.criancas c where c.id = p_source_id for key share;
  if not found then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;
  perform 1 from public.caa_members m
    where m.crianca_id = p_source_id and m.professional_id = v_uid
      and m.approved_at is not null and m.board_access
    for share;
  if not found then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;

  select b.version into v_target_version
    from public.caa_board_settings b where b.crianca_id = p_target_id;
  if coalesce(v_target_version, 0) is distinct from p_expected_version then
    raise sqlstate '40001' using message = 'Target board settings changed. Reload before retrying.';
  end if;

  if exists (select 1 from public.caa_board_settings b where b.crianca_id = p_target_id)
    or exists (select 1 from public.caa_custom_symbols s where s.crianca_id = p_target_id)
    or exists (select 1 from public.caa_catalog_overrides o where o.crianca_id = p_target_id) then
    raise invalid_parameter_value using message = 'Target board must be empty.';
  end if;

  select array(
    select s.id::text from public.caa_custom_symbols s
    where s.crianca_id = p_source_id and s.image_path is not null
  ) into v_excluded_ids;

  for v_sym in
    select * from public.caa_custom_symbols s
    where s.crianca_id = p_source_id and s.arasaac_id is not null and s.image_path is null
    order by s.created_at, s.id
  loop
    insert into public.caa_custom_symbols (
      crianca_id, created_by, label, speech_text, categories, arasaac_id, image_path, hidden
    ) values (
      p_target_id, v_uid, v_sym.label, v_sym.speech_text, v_sym.categories, v_sym.arasaac_id, null, v_sym.hidden
    ) returning id into v_new_id;
    v_id_map := jsonb_set(v_id_map, array[v_sym.id::text], to_jsonb(v_new_id::text));
  end loop;

  insert into public.caa_catalog_overrides (crianca_id, symbol_id, arasaac_id, reviewed_by)
    select p_target_id, o.symbol_id, o.arasaac_id, v_uid
    from public.caa_catalog_overrides o
    where o.crianca_id = p_source_id;

  select b.settings into v_source_settings
    from public.caa_board_settings b where b.crianca_id = p_source_id;
  v_cloned_settings := comunica_board_private.remap_board_settings(
    v_source_settings, v_id_map, v_excluded_ids
  );

  return query
    insert into public.caa_board_settings (crianca_id, settings)
    values (p_target_id, v_cloned_settings)
    returning *;
end;
$$;

create function public.record_caa_professional_activity(
  p_crianca_id uuid,
  p_event_type text,
  p_pictograma_id text,
  p_rotulo text,
  p_categoria text,
  p_symbol_source text,
  p_arasaac_id integer,
  p_session_id uuid
)
returns public.comunicacoes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_row public.comunicacoes;
begin
  if v_uid is null or not comunica_react_private.has_role('fonoaudiologo')
    or public.caa_admin_allowed() is distinct from true
    or not comunica_links_private.is_member(p_crianca_id) then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;

  select c.usuario_id into v_owner from public.criancas c where c.id = p_crianca_id for key share;
  if not found then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;
  perform 1 from public.caa_members m
    where m.crianca_id = p_crianca_id and m.professional_id = v_uid
      and m.approved_at is not null and m.board_access
    for share;
  if not found then
    raise insufficient_privilege using message = 'Permission denied.';
  end if;

  if exists (
    select 1 from public.caa_board_settings b
    where b.crianca_id = p_crianca_id and b.settings->'historyRecording' = 'false'::jsonb
  ) then
    raise insufficient_privilege using message = 'History recording is disabled for this patient.';
  end if;

  if p_event_type not in ('symbol_selection', 'message_playback') then
    raise invalid_parameter_value using message = 'Invalid communication event type.';
  end if;

  if p_symbol_source = 'custom' and not exists (
    select 1 from public.caa_custom_symbols s
    where s.crianca_id = p_crianca_id and s.id::text = p_pictograma_id
  ) then
    raise invalid_parameter_value using message = 'Invalid custom symbol for this patient.';
  end if;

  insert into public.comunicacoes (
    usuario_id, author_id, crianca_id, event_type, pictograma_id, rotulo,
    categoria, symbol_source, arasaac_id, session_id
  ) values (
    v_owner, v_uid, p_crianca_id, p_event_type, p_pictograma_id, p_rotulo,
    p_categoria, p_symbol_source, p_arasaac_id, p_session_id
  ) returning * into v_row;
  return v_row;
end;
$$;

revoke all on function comunica_board_private.remap_board_settings(jsonb, jsonb, text[])
  from public, anon, authenticated;
revoke all on function public.create_caa_professional_patient(text),
  public.duplicate_caa_professional_board(uuid, uuid, integer),
  public.record_caa_professional_activity(uuid, text, text, text, text, text, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.create_caa_professional_patient(text),
  public.duplicate_caa_professional_board(uuid, uuid, integer),
  public.record_caa_professional_activity(uuid, text, text, text, text, text, integer, uuid)
  to authenticated;

notify pgrst, 'reload schema';
commit;
