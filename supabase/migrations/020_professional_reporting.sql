begin;
set local lock_timeout = '5s';

-- Keep prior events in recorded-day totals without treating them as confirmed uses.
create or replace function public.summarize_caa_activity(p_crianca_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_today date := (pg_catalog.now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_from is null or p_to is null or p_from < date '2020-01-01' or p_to > v_today
    or p_from > p_to or p_to - p_from >= 366 then
    raise invalid_parameter_value using message = 'Invalid activity period.';
  end if;
  v_start := p_from::timestamp at time zone 'America/Sao_Paulo';
  v_end := (p_to + 1)::timestamp at time zone 'America/Sao_Paulo';
  return (
    with events as materialized (
      select c.created_at, c.id, c.event_type, c.symbol_source, c.pictograma_id,
        case when c.event_type = 'symbol_selection' then c.rotulo end as rotulo,
        c.categoria
      from public.comunicacoes c
      where c.crianca_id = p_crianca_id and c.created_at >= v_start and c.created_at < v_end
    ), totals as (
      select count(*) filter (where event_type = 'symbol_selection') as selections,
        count(*) filter (where event_type = 'message_playback') as messages,
        count(*) filter (where event_type = 'legacy_symbol') as legacy,
        count(distinct (created_at at time zone 'America/Sao_Paulo')::date) as recorded_days
      from events
    ), daily_counts as (
      select (created_at at time zone 'America/Sao_Paulo')::date as day,
        count(*) filter (where event_type = 'symbol_selection') as selections,
        count(*) filter (where event_type = 'message_playback') as messages
      from events where event_type <> 'legacy_symbol' group by 1
    ), category_counts as (
      select categoria as label, count(*) as count from events
      where event_type = 'symbol_selection' and categoria is not null
      group by categoria
    ), symbol_counts as (
      select symbol_source, pictograma_id, count(*) as count
      from events where event_type = 'symbol_selection' and pictograma_id is not null
      group by symbol_source, pictograma_id
    ), latest_symbol_labels as (
      select distinct on (symbol_source, pictograma_id) symbol_source, pictograma_id, rotulo
      from events where event_type = 'symbol_selection' and pictograma_id is not null
      order by symbol_source, pictograma_id, created_at desc, id desc
    ), popular_symbols as (
      select s.symbol_source || ':' || s.pictograma_id as id, l.rotulo as label, s.count,
        s.symbol_source = 'custom' as custom
      from symbol_counts s join latest_symbol_labels l using (symbol_source, pictograma_id)
      order by s.count desc, l.rotulo, s.symbol_source, s.pictograma_id limit 6
    )
    select pg_catalog.jsonb_build_object(
      'selections', t.selections, 'messages', t.messages, 'legacy', t.legacy,
      'daysWithRecords', t.recorded_days,
      'symbols', (select count(*) from symbol_counts),
      'categories', (select count(*) from category_counts),
      'days', coalesce((select pg_catalog.jsonb_agg(d order by d.day) from daily_counts d), '[]'::jsonb),
      'byCategory', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(c.label, c.count)
        order by c.count desc, c.label) from category_counts c), '[]'::jsonb),
      'top', coalesce((select pg_catalog.jsonb_agg(p order by p.count desc, p.label, p.id)
        from popular_symbols p), '[]'::jsonb)
    )
    from totals t
  );
end;
$$;

-- Existing history callers keep the same signature and the same per-page bound.
create or replace function public.query_caa_history(
  p_crianca_id uuid, p_from date, p_to date, p_event_type text, p_search text,
  p_before_time timestamptz, p_before_id uuid
)
returns setof public.comunicacoes
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_today date := (pg_catalog.now() at time zone 'America/Sao_Paulo')::date;
begin
  if (p_from is null) <> (p_to is null)
    or (p_from is not null and (p_from < date '2020-01-01' or p_to > v_today or p_from > p_to))
    or (p_before_time is null) <> (p_before_id is null)
    or (p_event_type is not null and p_event_type not in ('symbol_selection', 'message_playback', 'legacy_symbol'))
    or pg_catalog.char_length(p_search) > 160 then
    raise invalid_parameter_value using message = 'Invalid history filter.';
  end if;

  v_start := p_from::timestamp at time zone 'America/Sao_Paulo';
  v_end := (p_to + 1)::timestamp at time zone 'America/Sao_Paulo';
  return query
    select c.* from public.comunicacoes c
    where c.crianca_id = p_crianca_id
      and (v_start is null or (c.created_at >= v_start and c.created_at < v_end))
      and (p_before_time is null or (c.created_at, c.id) < (p_before_time, p_before_id))
      and (p_event_type is null or c.event_type = p_event_type)
      and (coalesce(p_search, '') = '' or pg_catalog.strpos(
        pg_catalog.lower(pg_catalog.regexp_replace(
          pg_catalog.regexp_replace(pg_catalog.normalize(pg_catalog.concat_ws(' ',
            c.rotulo, c.categoria, case c.event_type
              when 'symbol_selection' then 'Seleção de símbolo'
              when 'message_playback' then 'Mensagem reproduzida'
              else 'Registro anterior'
            end,
            case when c.symbol_source = 'custom' then 'Personalizado' end
          ), 'NFD'), U&'[\0300-\036f]', '', 'g'),
          '[[:space:]]+', ' ', 'g'
        )), p_search
      ) > 0)
    order by c.created_at desc, c.id desc
    limit 101;
end;
$$;

notify pgrst, 'reload schema';
commit;
