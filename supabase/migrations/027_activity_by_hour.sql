begin;
set local lock_timeout = '5s';

-- Adds symbol selections per hour (Sao Paulo), in total and per word, to the same summary.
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
    ), hourly_counts as (
      select extract(hour from created_at at time zone 'America/Sao_Paulo')::integer as hour, count(*) as count
      from events where event_type = 'symbol_selection' group by 1
    ), symbol_hours as (
      select symbol_source, pictograma_id,
        extract(hour from created_at at time zone 'America/Sao_Paulo')::integer as hour, count(*) as count
      from events where event_type = 'symbol_selection' and pictograma_id is not null
      group by 1, 2, 3
    ), listed_words as (
      select s.symbol_source || ':' || s.pictograma_id as id, l.rotulo as label, s.count,
        s.symbol_source = 'custom' as custom,
        (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(h.hour, h.count) order by h.hour)
          from symbol_hours h
          where h.symbol_source = s.symbol_source and h.pictograma_id = s.pictograma_id) as hours
      from symbol_counts s join latest_symbol_labels l using (symbol_source, pictograma_id)
      order by s.count desc, l.rotulo, s.symbol_source, s.pictograma_id limit 100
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
        from popular_symbols p), '[]'::jsonb),
      'hours', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(h.hour, h.count)
        order by h.hour) from hourly_counts h), '[]'::jsonb),
      'words', coalesce((select pg_catalog.jsonb_agg(w order by w.count desc, w.label, w.id)
        from listed_words w), '[]'::jsonb)
    )
    from totals t
  );
end;
$$;

notify pgrst, 'reload schema';
commit;
