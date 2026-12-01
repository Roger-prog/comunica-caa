import type { PatientObservation } from "./database.types";
import { supabase } from "./supabase";

const PAGE_SIZE = 50;

function client() {
  if (!supabase) throw new Error("A conexão com as observações está indisponível.");
  return supabase;
}

export async function listPatientObservations(
  patientId: string, signal: AbortSignal, cursor?: PatientObservation,
) {
  const { data, error } = await client().rpc("list_caa_patient_observations", {
    p_crianca_id: patientId, p_before_time: cursor?.created_at ?? null, p_before_id: cursor?.id ?? null,
  }).abortSignal(signal);
  if (error || !data) throw new Error("Não foi possível carregar as observações. Verifique se o vínculo está ativo.");
  return { canWrite: data.can_write, items: data.items.slice(0, PAGE_SIZE), hasOlder: data.items.length > PAGE_SIZE };
}

export async function savePatientObservation(patientId: string, noteId: string | null, text: string) {
  const { error } = await client().rpc("save_caa_patient_observation", {
    p_crianca_id: patientId, p_note_id: noteId, p_observation: text,
  });
  if (error) throw new Error("Não foi possível salvar a observação. Verifique se você ainda tem permissão.");
}

export async function deletePatientObservation(patientId: string, noteId: string) {
  const { error } = await client().rpc("delete_caa_patient_observation", { p_crianca_id: patientId, p_note_id: noteId });
  if (error) throw new Error("Não foi possível excluir a observação. Verifique se você ainda tem permissão.");
}
