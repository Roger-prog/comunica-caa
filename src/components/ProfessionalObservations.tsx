import { useEffect, useId, useState } from "react";
import { activityDateTime } from "../lib/activityEvents";
import type { PatientObservation } from "../lib/database.types";
import { deletePatientObservation, listPatientObservations, savePatientObservation } from "../lib/patientObservations";

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível concluir esta ação.";
}

function ObservationDate({ timestamp }: { timestamp: string }) {
  return <time dateTime={timestamp}>{activityDateTime.format(new Date(timestamp))}</time>;
}

type NoteAction =
  | { kind: "write"; noteId: string | null; text: string }
  | { kind: "delete"; noteId: string };

export function ProfessionalObservations({
  patientId, revision, onChanged,
}: { patientId: string; revision: number; onChanged?: () => void }) {
  const titleId = useId();
  const [list, setList] = useState<{
    items: PatientObservation[]; canWrite: boolean; hasOlder: boolean;
  }>();
  const [request, setRequest] = useState<{ cursor?: PatientObservation; revision: number }>();
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<NoteAction>();
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const cursor = request?.revision === revision ? request.cursor : undefined;
    setLoading(true);
    setLoadError("");
    void listPatientObservations(patientId, controller.signal, cursor).then((page) => {
      if (!controller.signal.aborted) {
        setList((previous) => ({ ...page, items: cursor ? [...(previous?.items ?? []), ...page.items] : page.items }));
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        if (!cursor) setList(undefined);
        setLoadError(errorText(error));
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [patientId, request, revision]);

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
        await savePatientObservation(patientId, action.noteId, action.text.trim());
      }
      setAction(undefined);
      setStatus(action.kind === "delete" ? "Observação excluída." : "Observação salva.");
      setRequest({ revision });
      onChanged?.();
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  function noteForm(editing: Extract<NoteAction, { kind: "write" }>) {
    return (
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void apply(); }}>
        <label className="grid gap-2 text-sm font-medium">
          Observação sobre o acompanhamento
          <textarea className="input-field" autoFocus maxLength={2000} rows={3} required value={editing.text}
            disabled={saving} onChange={(event) => setAction({ ...editing, text: event.target.value })} />
        </label>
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
      {status && <p role="status" className="text-sm">{status}</p>}
      {loading && <p role="status" className="text-sm">Carregando observações…</p>}
      {loadError && <div className="space-y-2">
        <p role="alert" className="text-sm text-red-800 dark:text-red-300">{loadError}</p>
        <button type="button" className="button-secondary" onClick={() => setRequest({ revision })}>Atualizar observações</button>
      </div>}
      {list?.canWrite && !action && <button type="button" className="button-secondary"
        onClick={() => begin({ kind: "write", noteId: null, text: "" })}>Adicionar observação sobre a prancha</button>}
      {action?.kind === "write" && action.noteId === null && noteForm(action)}
      {!loading && !loadError && !list?.items.length && <p className="text-sm text-stone-600">Nenhuma observação registrada.</p>}
      {!!list?.items.length && (
        <ul className="space-y-3">
          {list.items.map((note) => (
            <li key={note.id} className="space-y-3 rounded-xl border border-stone-200 p-4">
              <div>
                <p className="font-semibold break-words">{note.author_name}</p>
                <p className="text-sm text-stone-600">Paciente {note.patient_name} · <ObservationDate timestamp={note.created_at} /></p>
                {note.updated_at !== note.created_at && <p className="text-sm text-stone-600">
                  Editada em <ObservationDate timestamp={note.updated_at} />
                </p>}
              </div>
              {note.recording_created_at && <p className="text-sm text-stone-700">
                Gravação de {note.recording_practice} · <ObservationDate timestamp={note.recording_created_at} />
              </p>}
              <p className="whitespace-pre-wrap break-words">{note.observation}</p>
              {note.can_edit && !action && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="button-secondary"
                    onClick={() => begin({ kind: "write", noteId: note.id, text: note.observation })}>Editar observação</button>
                  <button type="button" className="button-secondary"
                    onClick={() => begin({ kind: "delete", noteId: note.id })}>Excluir observação</button>
                </div>
              )}
              {action?.kind === "write" && action.noteId === note.id && noteForm(action)}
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
        onClick={() => setRequest({ cursor: list.items.at(-1), revision })}>Carregar observações anteriores</button>}
    </section>
  );
}
