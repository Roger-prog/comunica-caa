import { useEffect, useId, useState } from "react";
import { activityDateTime, todayInSaoPaulo, type ActivityPeriod } from "../lib/activityEvents";
import type { PatientObservation } from "../lib/database.types";
import { deletePatientObservation, listPatientObservations, savePatientObservation } from "../lib/patientObservations";
import { listRecordings, type Recording } from "../lib/pronunciation";

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível concluir esta ação.";
}

function ObservationDate({ timestamp }: { timestamp: string }) {
  return <time dateTime={timestamp}>{activityDateTime.format(new Date(timestamp))}</time>;
}

type NoteAction =
  | { kind: "write"; noteId: string | null; text: string; recordingId: string | null }
  | { kind: "delete"; noteId: string };

function RecordingReferencePicker({
  patientId, currentNote, selectedId, onChange, disabled,
}: {
  patientId: string;
  currentNote?: PatientObservation;
  selectedId: string | null;
  onChange: (id: string | null) => void;
  disabled: boolean;
}) {
  const [page, setPage] = useState<{ items: Recording[]; hasOlder: boolean }>();
  const [cursor, setCursor] = useState<Recording>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void listRecordings(patientId, cursor, controller.signal).then((response) => {
      if (controller.signal.aborted) return;
      setPage((previous) => ({
        ...response, items: cursor ? [...(previous?.items ?? []), ...response.items] : response.items,
      }));
    }).catch((problem: unknown) => {
      if (!controller.signal.aborted) {
        setPage(undefined);
        setError(errorText(problem));
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [patientId, cursor]);

  const permitted = page?.items.filter((recording) => recording.can_observe) ?? [];
  const existingId = currentNote?.recording_id;
  const existingDate = currentNote?.recording_created_at;
  return (
    <div className="space-y-2">
      <label className="grid gap-2 text-sm font-medium">
        Gravação vinculada
        <select className="input-field" value={selectedId ?? ""} disabled={disabled || loading || Boolean(error)}
          onChange={(event) => onChange(event.target.value || null)}>
          <option value="">Sem gravação vinculada</option>
          {existingId && existingDate && !permitted.some((recording) => recording.id === existingId) && (
            <option value={existingId}>{currentNote.recording_practice} · {activityDateTime.format(new Date(existingDate))}</option>
          )}
          {permitted.map((recording) => (
            <option key={recording.id} value={recording.id}>
              {recording.practice} · {activityDateTime.format(new Date(recording.created_at))}
            </option>
          ))}
        </select>
      </label>
      {loading && <p role="status" className="text-sm">Carregando gravações disponíveis…</p>}
      {error && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{error}</p>}
      {!loading && !error && !permitted.length && !existingId && <p className="text-sm text-stone-600">Nenhuma gravação disponível para vincular.</p>}
      {page?.hasOlder && (
        <button type="button" className="button-secondary" disabled={disabled || loading}
          onClick={() => setCursor(page.items.at(-1))}>Carregar mais gravações para vincular</button>
      )}
    </div>
  );
}

type Props = {
  patientId: string;
  revision: number;
  period?: ActivityPeriod | null;
  onChanged?: () => void;
};

export function ProfessionalObservations(props: Props) {
  const periodKey = props.period === null ? "invalid" : props.period
    ? `${props.period.from}/${props.period.to}` : "all";
  return <ObservationList key={`${props.patientId}/${periodKey}`} {...props} />;
}

function ObservationList({ patientId, revision, period, onChanged }: Props) {
  const titleId = useId();
  const [list, setList] = useState<Awaited<ReturnType<typeof listPatientObservations>>>();
  const [request, setRequest] = useState<{ cursor?: PatientObservation; snapshot?: string; revision: number }>();
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<NoteAction>();
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [status, setStatus] = useState("");
  const from = period?.from;
  const to = period?.to;
  const invalidPeriod = period === null;

  useEffect(() => {
    if (invalidPeriod) return;
    const controller = new AbortController();
    const current = request?.revision === revision ? request : undefined;
    const cursor = current?.cursor;
    setLoading(true);
    setLoadError("");
    void listPatientObservations(patientId, controller.signal, {
      cursor, snapshot: current?.snapshot, period: from && to ? { from, to } : undefined,
    }).then((page) => {
      if (!controller.signal.aborted) {
        setList((previous) => {
          const olderItems = cursor ? previous?.items.filter((note) => page.canReadRecordings || !note.recording_id) ?? [] : [];
          return { ...page, items: [...olderItems, ...page.items] };
        });
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setList(undefined);
        setLoadError(errorText(error));
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [patientId, request, revision, invalidPeriod, from, to]);

  function begin(next: NoteAction | undefined) {
    setAction(next);
    setActionError("");
    setStatus("");
  }

  async function apply() {
    if (!action || saving) return;
    setSaving(true);
    setActionError("");
    try {
      if (action.kind === "delete") {
        await deletePatientObservation(patientId, action.noteId);
      } else {
        await savePatientObservation(patientId, action.noteId, action.text.trim(), action.recordingId);
      }
      setAction(undefined);
      const outsidePeriod = action.kind === "write" && !action.noteId && to && to < todayInSaoPaulo();
      setStatus(action.kind === "delete" ? "Observação excluída."
        : outsidePeriod ? "Observação salva. O registro está fora do período selecionado." : "Observação salva.");
      setRequest({ revision });
      onChanged?.();
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  function noteForm(editing: Extract<NoteAction, { kind: "write" }>, note?: PatientObservation) {
    return (
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void apply(); }}>
        <label className="grid gap-2 text-sm font-medium">
          Observação sobre o acompanhamento
          <textarea className="input-field" autoFocus maxLength={2000} rows={3} required value={editing.text}
            disabled={saving} onChange={(event) => setAction({ ...editing, text: event.target.value })} />
        </label>
        {list?.canAttach && (
          <RecordingReferencePicker patientId={patientId} currentNote={note} selectedId={editing.recordingId}
            onChange={(recordingId) => setAction({ ...editing, recordingId })} disabled={saving} />
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="button-primary" disabled={saving || !editing.text.trim()}>Salvar observação</button>
          <button type="button" className="button-secondary" disabled={saving} onClick={() => begin(undefined)}>Cancelar</button>
        </div>
        {actionError && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{actionError}</p>}
      </form>
    );
  }

  return (
    <section className="surface space-y-4 p-5 sm:p-6" aria-labelledby={titleId}>
      <h2 id={titleId} className="text-xl font-semibold">Observações profissionais</h2>
      {invalidPeriod && <p className="text-sm text-stone-600">Selecione um período válido para consultar as observações.</p>}
      {status && <p role="status" className="text-sm">{status}</p>}
      {loading && !invalidPeriod && <p role="status" className="text-sm">Carregando observações…</p>}
      {loadError && <div className="space-y-2">
        <p role="alert" className="text-sm text-red-800 dark:text-red-300">{loadError}</p>
        <button type="button" className="button-secondary" onClick={() => setRequest({ revision })}>Atualizar observações</button>
      </div>}
      {list?.canWrite && !action && <button type="button" className="button-secondary"
        onClick={() => begin({ kind: "write", noteId: null, text: "", recordingId: null })}>Adicionar observação sobre a prancha</button>}
      {action?.kind === "write" && action.noteId === null && noteForm(action)}
      {!loading && !loadError && !list?.items.length && (
        <p className="text-sm text-stone-600">{period ? "Nenhuma observação registrada neste período." : "Nenhuma observação registrada."}</p>
      )}
      {!!list?.items.length && (
        <ul className="space-y-3">
          {list.items.map((note) => (
            <li key={note.id} className="space-y-3 rounded-xl border border-stone-200 p-4">
              <div>
                <p className="font-semibold break-words">{note.author_name}</p>
                <p className="text-sm text-stone-600">{note.author_category ?? "Categoria profissional não informada"}</p>
                <p className="text-sm text-stone-600">Paciente {note.patient_name} · <ObservationDate timestamp={note.created_at} /></p>
                {note.updated_at !== note.created_at && <p className="text-sm text-stone-600">
                  Editada em <ObservationDate timestamp={note.updated_at} />
                </p>}
                <p className="text-xs text-stone-600 break-all">ID da observação <span className="font-mono">{note.id}</span></p>
              </div>
              {note.recording_created_at && <p className="text-sm text-stone-700">
                Gravação de {note.recording_practice} · <ObservationDate timestamp={note.recording_created_at} />
              </p>}
              <p className="whitespace-pre-wrap break-words">{note.observation}</p>
              {list.canWrite && note.can_edit && (!note.recording_id || list.canAttach) && !action && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="button-secondary"
                    onClick={() => begin({
                      kind: "write", noteId: note.id, text: note.observation, recordingId: note.recording_id,
                    })}>Editar observação</button>
                  <button type="button" className="button-secondary"
                    onClick={() => begin({ kind: "delete", noteId: note.id })}>Excluir observação</button>
                </div>
              )}
              {action?.kind === "write" && action.noteId === note.id && noteForm(action, note)}
              {action?.kind === "delete" && action.noteId === note.id && <div
                role="group" aria-label="Confirmar exclusão da observação" className="space-y-2">
                <p>Excluir esta observação?</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="button-secondary" disabled={saving} onClick={() => begin(undefined)}>Cancelar</button>
                  <button type="button" className="button-primary" disabled={saving} onClick={() => void apply()}>Confirmar exclusão</button>
                </div>
                {actionError && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{actionError}</p>}
              </div>}
            </li>
          ))}
        </ul>
      )}
      {list?.hasOlder && <button type="button" className="button-secondary" disabled={loading || Boolean(action)}
        onClick={() => setRequest({ cursor: list.items.at(-1), snapshot: list.snapshot, revision })}>Carregar observações anteriores</button>}
    </section>
  );
}
