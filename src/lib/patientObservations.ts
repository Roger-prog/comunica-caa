import type { ActivityPeriod } from "./activityEvents";
import type { PatientObservation } from "./database.types";
import { supabase } from "./supabase";

const PAGE_SIZE = 50;
const MAX_REPORT_OBSERVATIONS = 500;

export class PatientObservationError extends Error {}

type ObservationQuery = {
  period?: ActivityPeriod;
  cursor?: Pick<PatientObservation, "created_at" | "id">;
  snapshot?: string;
};

function client() {
  if (!supabase) throw new PatientObservationError("A conexão com as observações está indisponível.");
  return supabase;
}

async function queryObservations(
  patientId: string, signal: AbortSignal | undefined, { period, cursor, snapshot }: ObservationQuery,
  limit: number,
) {
  let request = client().rpc("list_caa_patient_observations", {
    p_crianca_id: patientId, p_before_time: cursor?.created_at ?? null, p_before_id: cursor?.id ?? null,
    p_from: period?.from ?? null, p_to: period?.to ?? null, p_snapshot: snapshot ?? null, p_limit: limit,
  });
  if (signal) request = request.abortSignal(signal);
  const { data, error } = await request;
  if (error || !Array.isArray(data?.items) || data.items.some((item) => item.patient_id !== patientId)) {
    throw new PatientObservationError("Não foi possível carregar as observações. Verifique se o vínculo está ativo.");
  }
  return data;
}

export async function listPatientObservations(
  patientId: string, signal: AbortSignal, query: ObservationQuery = {},
) {
  const data = await queryObservations(patientId, signal, query, PAGE_SIZE);
  return {
    canWrite: data.can_write,
    canAttach: data.can_attach,
    canReadRecordings: data.can_read_recordings,
    snapshot: data.snapshot,
    items: data.items.slice(0, PAGE_SIZE),
    hasOlder: data.items.length > PAGE_SIZE,
  };
}

export async function fetchReportObservations(
  patientId: string, period: ActivityPeriod, signal?: AbortSignal,
): Promise<PatientObservation[]> {
  const collected: PatientObservation[] = [];
  const seen = new Set<string>();
  let snapshot: string | undefined;
  let cursor: PatientObservation | undefined;
  let recordingAccess: boolean | undefined;

  function verifyAccess(data: { can_write: boolean; can_read_recordings: boolean }) {
    if (!data.can_write || (recordingAccess !== undefined && recordingAccess !== data.can_read_recordings)) {
      throw new PatientObservationError("A autorização para o relatório mudou. Selecione o paciente e tente novamente.");
    }
  }

  for (;;) {
    const data = await queryObservations(patientId, signal, { period, cursor, snapshot }, PAGE_SIZE);
    verifyAccess(data);
    snapshot = data.snapshot;
    recordingAccess = data.can_read_recordings;
    const page = data.items.slice(0, PAGE_SIZE);
    for (const item of page) {
      if (seen.has(item.id)) throw new PatientObservationError("Os dados das observações mudaram. Gere o relatório novamente.");
      seen.add(item.id);
    }
    collected.push(...page);
    if (data.items.length <= PAGE_SIZE) break;
    if (collected.length >= MAX_REPORT_OBSERVATIONS) {
      throw new PatientObservationError("O período contém mais de 500 observações. Reduza o intervalo para exportar o relatório completo.");
    }
    cursor = page.at(-1);
  }
  const access = await queryObservations(patientId, signal, { period, snapshot }, 0);
  verifyAccess(access);
  return collected;
}

export async function verifyReportObservations(
  patientId: string, notes: readonly PatientObservation[], signal?: AbortSignal,
) {
  if (!notes.length) return;
  let request = client().rpc("verify_caa_report_observations", {
    p_crianca_id: patientId,
    p_note_ids: notes.map((note) => note.id),
    p_versions: notes.map((note) => note.updated_at),
  });
  if (signal) request = request.abortSignal(signal);
  const { data, error } = await request;
  if (error || data !== true) {
    throw new PatientObservationError("As observações ou suas permissões mudaram. Gere o relatório novamente.");
  }
}

export async function savePatientObservation(
  patientId: string, noteId: string | null, text: string, recordingId: string | null,
) {
  const { error } = await client().rpc("save_caa_patient_observation", {
    p_crianca_id: patientId, p_note_id: noteId, p_observation: text, p_recording_id: recordingId,
  });
  if (error?.code === "23505") throw new PatientObservationError("Você já tem uma observação vinculada a esta gravação.");
  if (error) throw new PatientObservationError("Não foi possível salvar a observação. Verifique se você ainda tem permissão.");
}

export async function deletePatientObservation(patientId: string, noteId: string) {
  const { error } = await client().rpc("delete_caa_patient_observation", { p_crianca_id: patientId, p_note_id: noteId });
  if (error) throw new PatientObservationError("Não foi possível excluir a observação. Verifique se você ainda tem permissão.");
}
