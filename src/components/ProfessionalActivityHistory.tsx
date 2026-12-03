import { useEffect, useId, useState } from "react";
import type { Pictogram } from "../data/pictograms";
import { demoProfessionalEvents } from "../hooks/useProfessionalDashboard";
import { activityDateTime, eventTypeLabel, filterActivity, type ActivityFilter, type ActivityPeriod } from "../lib/activityEvents";
import type { Comunicacao } from "../lib/database.types";
import { fetchProfessionalHistoryPage, ProfessionalError } from "../lib/professional";
import { ActivitySymbol } from "./ActivitySymbol";

const DEMO_PAGE_SIZE = 100;

export function ProfessionalActivityHistory({ patient, period, preview, catalog }: {
  patient: { id: string; nome: string };
  period: ActivityPeriod;
  preview: boolean;
  catalog?: ReadonlyMap<string, Pictogram>;
}) {
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [search, setSearch] = useState("");
  const [cursors, setCursors] = useState<(Comunicacao | undefined)[]>([undefined]);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; events: Comunicacao[]; hasOlder: boolean; error?: string }>();
  const labelId = useId();
  const cursor = cursors.at(-1);
  const key = JSON.stringify([patient.id, period.from, period.to, filter, search, cursor?.id, retry]);
  const current = result?.key === key ? result : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const load = async () => {
        if (!preview) return fetchProfessionalHistoryPage(patient.id, period, filter, search, cursor, controller.signal);
        const events = filterActivity(demoProfessionalEvents(patient.id, period), filter, search);
        const start = cursor ? events.findIndex((event) => event.id === cursor.id) + 1 : 0;
        return { events: events.slice(start, start + DEMO_PAGE_SIZE), hasOlder: events.length > start + DEMO_PAGE_SIZE };
      };

      void load().then((page) => {
        if (!controller.signal.aborted) setResult({ key, ...page });
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({
          key, events: [], hasOlder: false,
          error: error instanceof ProfessionalError ? error.message : "Não foi possível carregar os registros do período. Tente novamente.",
        });
      });
    }, search && !cursor ? 200 : 0);

    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [key, patient.id, period.from, period.to, filter, search, cursor, preview]);

  return <section className="surface min-w-0 space-y-4 p-4 sm:p-5" aria-labelledby={labelId}>
    <h3 id={labelId} className="font-semibold">Registros detalhados</h3>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-medium">
        Tipo de evento
        <select className="input-field" value={filter} onChange={(event) => {
          setFilter(event.target.value as ActivityFilter);
          setCursors([undefined]);
        }}>
          <option value="all">Todos os eventos</option>
          <option value="symbol_selection">Seleções de símbolos</option>
          <option value="message_playback">Mensagens reproduzidas</option>
          <option value="legacy_symbol">Registros sem tipo confirmado</option>
        </select>
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Buscar símbolos e mensagens
        <input className="input-field" type="search" maxLength={160} value={search} onChange={(event) => {
          setSearch(event.target.value);
          setCursors([undefined]);
        }} />
      </label>
    </div>
    <p className="text-xs text-stone-600">Tipo de evento e busca filtram a tabela. A exportação usa o período analisado.</p>
    {!current ? (
      <p role="status" className="text-sm text-stone-600">Carregando comunicações…</p>
    ) : current.error ? (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-red-800 dark:text-red-300">{current.error}</p>
        <button type="button" className="button-secondary" onClick={() => setRetry((value) => value + 1)}>Tentar novamente</button>
      </div>
    ) : current.events.length ? (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Comunicações de {patient.nome}</caption>
          <thead className="bg-brand-50"><tr>
            <th scope="col" className="px-3 py-3 font-semibold">Data e hora</th>
            <th scope="col" className="px-3 py-3 font-semibold">Símbolo ou mensagem</th>
            <th scope="col" className="px-3 py-3 font-semibold">Categoria</th>
          </tr></thead>
          <tbody className="divide-y divide-stone-100">
            {current.events.map((event) => (
              <tr key={event.id}>
                <td className="px-3 py-4 whitespace-nowrap"><time dateTime={event.created_at}>
                  {activityDateTime.format(new Date(event.created_at))}
                </time></td>
                <td className="max-w-64 px-3 py-4 font-medium break-words">
                  <div className="flex items-start gap-2">
                    <ActivitySymbol event={event} catalog={catalog} />
                    <div className="min-w-0">
                      <p className="break-words">{event.rotulo}</p>
                      <p className="mt-1 text-xs font-normal text-stone-600">
                        {eventTypeLabel(event)}{event.symbol_source === "custom" ? " · Personalizado" : ""}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="max-w-48 px-3 py-4 break-words">{event.categoria ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : <p className="text-sm text-stone-600">Nenhuma comunicação corresponde aos filtros.</p>}

    <nav aria-label="Paginação das comunicações" className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
      <p role="status" className="text-xs text-stone-600">Página {cursors.length}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="button-secondary" disabled={cursors.length <= 1}
          onClick={() => setCursors((items) => items.slice(0, -1))}>Anterior</button>
        <button type="button" className="button-secondary" disabled={!current?.hasOlder}
          onClick={() => setCursors((items) => [...items, current?.events.at(-1)])}>Próxima</button>
      </div>
    </nav>
  </section>;
}
