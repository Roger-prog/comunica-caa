import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PatientObservation } from "./database.types";
import { fetchReportObservations, verifyReportObservations } from "./patientObservations";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { rpc } }));

const patient = "patient-1";
const period = { from: "2026-11-02", to: "2026-11-03" };
const snapshot = "2026-12-01T15:00:00.230035+00:00";
const sample: PatientObservation = {
  id: "observation-0",
  patient_id: patient,
  patient_name: "Paciente fictício",
  author_name: "Profissional fictício",
  author_category: "Fonoaudiólogo",
  observation: "Observação fictícia",
  created_at: "2026-11-02T17:00:00.125456+00:00",
  updated_at: "2026-11-02T17:00:00.445621+00:00",
  recording_id: "recording-1",
  recording_practice: "Água",
  recording_created_at: "2026-11-02T12:00:00Z",
  can_edit: true,
};

function result(data: unknown) {
  const request = Promise.resolve({ data, error: null });
  return Object.assign(request, { abortSignal: vi.fn().mockReturnValue(request) });
}

function page(items: PatientObservation[], audioAccess = true) {
  return result({ can_write: true, can_attach: audioAccess, can_read_recordings: audioAccess, snapshot, items });
}

function exampleRows(first: number, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    ...sample, id: `observation-${first + index}`,
  }));
}

beforeEach(() => rpc.mockReset());

describe("PDF observations", () => {
  it("uses the same Brasília dates and snapshot for every page and probes access without more text", async () => {
    const rows = exampleRows(0, 51);
    const initial = page(rows);
    const signal = new AbortController().signal;
    rpc.mockReturnValueOnce(initial).mockReturnValueOnce(page(rows.slice(50))).mockReturnValueOnce(page([]));
    await expect(fetchReportObservations(patient, period, signal)).resolves.toEqual(rows);
    expect(initial.abortSignal).toHaveBeenCalledWith(signal);
    const expected = {
      p_crianca_id: patient, p_from: period.from, p_to: period.to,
      p_before_time: null, p_before_id: null, p_snapshot: null, p_limit: 50,
    };
    expect(rpc).toHaveBeenNthCalledWith(1, "list_caa_patient_observations", expected);
    expect(rpc).toHaveBeenNthCalledWith(2, "list_caa_patient_observations", {
      ...expected, p_before_time: rows[49].created_at, p_before_id: rows[49].id, p_snapshot: snapshot,
    });
    expect(rpc).toHaveBeenNthCalledWith(3, "list_caa_patient_observations", { ...expected, p_snapshot: snapshot, p_limit: 0 });
  });

  it("aborts an export when recording permissions change after the content is read", async () => {
    rpc.mockReturnValueOnce(page([sample])).mockReturnValueOnce(page([], false));
    await expect(fetchReportObservations(patient, period)).rejects.toThrow("autorização para o relatório mudou");
  });

  it("rejects patient mismatches and oversized periods without returning partial notes", async () => {
    rpc.mockReturnValueOnce(page([{ ...sample, patient_id: "other-patient" }]));
    await expect(fetchReportObservations(patient, period)).rejects.toThrow("Não foi possível carregar");
    rpc.mockClear();
    let first = 0;
    rpc.mockImplementation(() => {
      const rows = exampleRows(first, 51);
      first += 50;
      return page(rows);
    });
    await expect(fetchReportObservations(patient, period)).rejects.toThrow("mais de 500 observações");
    expect(rpc).toHaveBeenCalledTimes(10);
  });

  it("checks only versions for the final download and rejects changed or revoked observations", async () => {
    rpc.mockReturnValueOnce(result(true)).mockReturnValueOnce(result(false));
    await expect(verifyReportObservations(patient, [sample])).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("verify_caa_report_observations", {
      p_crianca_id: patient, p_note_ids: [sample.id], p_versions: [sample.updated_at],
    });
    await expect(verifyReportObservations(patient, [sample])).rejects.toThrow("observações ou suas permissões mudaram");
  });
});
