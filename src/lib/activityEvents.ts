import { normalizeVocabularyText } from "../data/pictograms";
import type { ActivityAggregate, Comunicacao } from "./database.types";

export type ActivityPeriod = { from: string; to: string };
export type ActivityEventType = Comunicacao["event_type"];
export type ActivityFilter = "all" | ActivityEventType;

const dayFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const activityDateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const hourFormatter = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" });
const hourInSaoPaulo = (date: Date) => Number(hourFormatter.formatToParts(date).find((part) => part.type === "hour")!.value);
const countHour = (hours: Map<number, number>, hour: number) => hours.set(hour, (hours.get(hour) ?? 0) + 1);
const hourPairs = (hours: Map<number, number>) => [...hours].sort(([a], [b]) => a - b);
const DAY_MS = 86_400_000;
const SESSION_IDLE_MS = 30 * 60_000;
export type ActivitySession = { id: string; lastAt: number };

export function nextActivitySession(previous: ActivitySession | undefined, now = Date.now()): ActivitySession {
  const withinSession = previous && now >= previous.lastAt && now - previous.lastAt < SESSION_IDLE_MS;
  return { id: withinSession ? previous.id : crypto.randomUUID(), lastAt: now };
}

export function groupHistoryBySession(events: readonly Comunicacao[]) {
  const sessions = new Map<string | null, Comunicacao[]>();
  for (const event of events) {
    const sessionId = event.session_id ?? null;
    const group = sessions.get(sessionId);
    if (group) group.push(event);
    else sessions.set(sessionId, [event]);
  }
  return [...sessions];
}

export function todayInSaoPaulo(now = new Date()) {
  return dayFormatter.format(now);
}

export function recentActivityPeriod(days: number, to = todayInSaoPaulo()): ActivityPeriod {
  return { from: new Date(Date.parse(to) - (days - 1) * DAY_MS).toISOString().slice(0, 10), to };
}

function dateValue(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : null;
}

export function validateActivityPeriod(
  period: ActivityPeriod, today = todayInSaoPaulo(), maximumDays = 366,
): string | null {
  const from = dateValue(period.from);
  const to = dateValue(period.to);
  if (from === null || to === null) return "Informe as datas inicial e final do período.";
  if (period.from < "2020-01-01" || period.to > today) return "Escolha datas entre 01/01/2020 e hoje.";
  if (from > to) return "A data inicial deve ser anterior ou igual à data final.";
  if ((to - from) / DAY_MS + 1 > maximumDays) return `Escolha um período de até ${maximumDays} dias.`;
  return null;
}

export function eventType(event: Comunicacao): ActivityEventType {
  return event.event_type ?? "legacy_symbol";
}

export function eventTypeLabel(event: Comunicacao): string {
  switch (eventType(event)) {
    case "symbol_selection": return "Seleção de símbolo";
    case "message_playback": return "Mensagem reproduzida";
    case "legacy_symbol": return "Registro anterior";
  }
}

export function filterActivity(events: readonly Comunicacao[], filter: ActivityFilter, search: string) {
  const query = normalizeVocabularyText(search);
  return events.filter((event) =>
    (filter === "all" || eventType(event) === filter)
    && (!query || normalizeVocabularyText(
      [event.rotulo, event.categoria, eventTypeLabel(event), event.symbol_source === "custom" ? "Personalizado" : ""].join(" "),
    ).includes(query)),
  );
}

export function activityInPeriod(events: readonly Comunicacao[], period: ActivityPeriod) {
  return events.filter((event) => {
    const day = todayInSaoPaulo(new Date(event.created_at));
    return day >= period.from && day <= period.to;
  });
}

type SymbolCount = { id: string; label: string; custom: boolean; count: number; latest: number; hours: Map<number, number> };
type DailyActivity = ActivityAggregate["days"][number];
export type ActivitySummary = Omit<ActivityAggregate, "days"> & { byDay: Map<string, DailyActivity> };

export function summarizeActivity(events: readonly Comunicacao[]): ActivitySummary {
  const symbols = new Map<string, SymbolCount>();
  const categories = new Map<string, number>();
  const hours = new Map<number, number>();
  const byDay = new Map<string, DailyActivity>();
  const recordedDays = new Set<string>();
  let selections = 0;
  let messages = 0;
  let legacy = 0;
  const seen = new Set<string>();
  for (const event of events) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    const type = eventType(event);
    const day = todayInSaoPaulo(new Date(event.created_at));
    recordedDays.add(day);
    if (type === "legacy_symbol") {
      legacy++;
      continue;
    }
    const daily = byDay.get(day) ?? { day, selections: 0, messages: 0 };
    byDay.set(day, daily);
    if (type === "message_playback") {
      daily.messages++;
      messages++;
      continue;
    }
    daily.selections++;
    selections++;
    const hour = hourInSaoPaulo(new Date(event.created_at));
    countHour(hours, hour);
    if (event.categoria) categories.set(event.categoria, (categories.get(event.categoria) ?? 0) + 1);
    if (event.pictograma_id) {
      const id = `${event.symbol_source}:${event.pictograma_id}`;
      const timestamp = Date.parse(event.created_at);
      const previous = symbols.get(id);
      symbols.set(id, {
        id,
        label: !previous || timestamp >= previous.latest ? event.rotulo : previous.label,
        custom: event.symbol_source === "custom",
        count: (previous?.count ?? 0) + 1,
        latest: Math.max(timestamp, previous?.latest ?? timestamp),
        hours: countHour(previous?.hours ?? new Map(), hour),
      });
    }
  }
  const words = [...symbols.values()].sort((a, b) =>
    b.count - a.count || a.label.localeCompare(b.label, "pt-BR") || a.id.localeCompare(b.id),
  ).slice(0, 100).map(({ id, label, count, custom, hours }) => ({ id, label, count, custom, hours: hourPairs(hours) }));
  const byCategory = [...categories].sort(([a, n], [b, m]) => m - n || a.localeCompare(b, "pt-BR"));
  return { selections, messages, legacy, daysWithRecords: recordedDays.size, byCategory, categories: categories.size, symbols: symbols.size, top: words.slice(0, 6), hours: hourPairs(hours), words, byDay };
}

export function dailyActivity(period: ActivityPeriod, byDay: ReadonlyMap<string, DailyActivity>) {
  const days: DailyActivity[] = [];
  for (let time = Date.parse(period.from); time <= Date.parse(period.to); time += DAY_MS) {
    const day = new Date(time).toISOString().slice(0, 10);
    days.push(byDay.get(day) ?? { day, selections: 0, messages: 0 });
  }
  return days;
}

/** Names up to three hours that share the highest count, such as "8h e 12h". */
export function busiestHours(hours: readonly (readonly [number, number])[]) {
  const peak = Math.max(...hours.map(([, count]) => count));
  return new Intl.ListFormat("pt-BR").format(
    hours.filter(([, count]) => count === peak).slice(0, 3).map(([hour]) => `${hour}h`));
}
