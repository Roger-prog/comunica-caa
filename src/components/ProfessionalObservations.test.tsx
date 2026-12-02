import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { PatientObservation } from "../lib/database.types";
import { deletePatientObservation, listPatientObservations, savePatientObservation } from "../lib/patientObservations";
import { ProfessionalObservations } from "./ProfessionalObservations";
import { listRecordings } from "../lib/pronunciation";

vi.mock("../lib/patientObservations", () => ({
  listPatientObservations: vi.fn(),
  savePatientObservation: vi.fn(),
  deletePatientObservation: vi.fn(),
}));
vi.mock("../lib/pronunciation", () => ({ listRecordings: vi.fn() }));

const observation: PatientObservation = {
  id: "note-1",
  patient_id: "patient-1",
  patient_name: "Paciente fictício",
  author_name: "Profissional fictício",
  author_category: "Fonoaudiólogo",
  observation: "Observação inicial",
  created_at: "2026-11-10T14:00:00Z",
  updated_at: "2026-11-10T14:00:00Z",
  recording_id: null,
  recording_practice: null,
  recording_created_at: null,
  can_edit: true,
};
const page = { items: [], canWrite: true, canAttach: false, canReadRecordings: false, hasOlder: false, snapshot: "2026-11-30T15:00:00Z" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listPatientObservations).mockResolvedValue(page);
});

it("lets an authorized professional create, update and delete a board observation", async () => {
  render(<ProfessionalObservations patientId="patient-1" revision={0} />);
  fireEvent.click(await screen.findByRole("button", { name: "Adicionar observação sobre a prancha" }));
  const input = screen.getByRole("textbox", { name: "Observação sobre o acompanhamento" });
  expect(input).toHaveFocus();
  fireEvent.change(input, { target: { value: "  Observação inicial " } });
  vi.mocked(listPatientObservations).mockResolvedValue({ ...page, items: [observation] });
  fireEvent.click(screen.getByRole("button", { name: "Salvar observação" }));
  expect(savePatientObservation).toHaveBeenCalledWith("patient-1", null, "Observação inicial", null);
  expect(await screen.findByText("Observação salva.")).toBeInTheDocument();
  expect(await screen.findByText("Observação inicial", { selector: "p" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Editar observação" }));
  expect(screen.getByRole("textbox")).toHaveValue(observation.observation);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Texto editado" } });
  vi.mocked(listPatientObservations).mockResolvedValue({
    ...page,
    items: [{ ...observation, observation: "Texto editado", updated_at: "2026-11-11T14:00:00Z" }],
  });
  fireEvent.click(screen.getByRole("button", { name: "Salvar observação" }));
  expect(savePatientObservation).toHaveBeenLastCalledWith("patient-1", observation.id, "Texto editado", null);
  expect(await screen.findByText("Texto editado", { selector: "p" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Excluir observação" }));
  expect(deletePatientObservation).not.toHaveBeenCalled();
  const confirm = screen.getByRole("group", { name: "Confirmar exclusão da observação" });
  vi.mocked(listPatientObservations).mockResolvedValue(page);
  fireEvent.click(within(confirm).getByRole("button", { name: "Confirmar exclusão" }));
  expect(deletePatientObservation).toHaveBeenCalledWith("patient-1", observation.id);
  expect(await screen.findByText("Observação excluída.")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText("Texto editado")).not.toBeInTheDocument());
});

it("shows the patient, author and related recording to an authorized reader without editing controls", async () => {
  vi.mocked(listPatientObservations).mockResolvedValue({
    ...page, canWrite: false, canReadRecordings: true,
    items: [{
      ...observation, can_edit: false, recording_id: "recording-1",
      recording_practice: "Água", recording_created_at: "2026-11-09T15:00:00Z",
    }],
  });
  render(<ProfessionalObservations patientId="patient-1" revision={0} />);
  const section = screen.getByRole("region", { name: "Observações profissionais" });
  expect(await within(section).findByText(observation.author_name)).toBeInTheDocument();
  expect(within(section).getByText("Fonoaudiólogo")).toBeInTheDocument();
  expect(within(section).getByText("note-1")).toBeInTheDocument();
  expect(within(section).getByText(/Paciente fictício/)).toBeInTheDocument();
  expect(within(section).getByText(/Gravação de Água/)).toBeInTheDocument();
  expect(within(section).queryByRole("button", { name: /Editar|Excluir|Adicionar/ })).not.toBeInTheDocument();
});

it("uses the report period, clears stale periods and stops querying when dates are invalid", async () => {
  vi.mocked(listPatientObservations).mockResolvedValueOnce({ ...page, items: [observation] });
  const first = { from: "2026-11-02", to: "2026-11-10" };
  const next = { from: "2026-11-11", to: "2026-11-12" };
  const { rerender } = render(<ProfessionalObservations patientId="patient-1" revision={0} period={first} />);
  await screen.findByText(observation.author_name);
  expect(listPatientObservations).toHaveBeenLastCalledWith("patient-1", expect.any(AbortSignal), { period: first });
  rerender(<ProfessionalObservations patientId="patient-1" revision={0} period={next} />);
  expect(screen.queryByText(observation.author_name)).not.toBeInTheDocument();
  await screen.findByText("Nenhuma observação registrada neste período.");
  expect(listPatientObservations).toHaveBeenLastCalledWith("patient-1", expect.any(AbortSignal), { period: next });
  rerender(<ProfessionalObservations patientId="patient-1" revision={0} period={null} />);
  expect(listPatientObservations).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Selecione um período válido para consultar as observações.")).toBeInTheDocument();
});

it("lets the writer attach only recordings with review permission", async () => {
  vi.mocked(listPatientObservations).mockResolvedValue({ ...page, canAttach: true, canReadRecordings: true });
  const clip = {
    id: "recording-1", practice: "Água", created_at: "2026-11-09T15:00:00Z",
    expires_at: "2027-01-09T15:00:00Z", can_delete: false, can_observe: true,
  };
  vi.mocked(listRecordings).mockResolvedValue({
    items: [clip, { ...clip, id: "recording-2", practice: "Outra", can_observe: false }], hasOlder: false,
  });
  render(<ProfessionalObservations patientId="patient-1" revision={0} />);
  fireEvent.click(await screen.findByRole("button", { name: "Adicionar observação sobre a prancha" }));
  expect(await screen.findByRole("option", { name: /Água/ })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: /Outra/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Gravação vinculada" }), { target: { value: clip.id } });
  fireEvent.change(screen.getByRole("textbox", { name: "Observação sobre o acompanhamento" }), { target: { value: "Nota fictícia" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar observação" }));
  expect(savePatientObservation).toHaveBeenCalledWith("patient-1", null, "Nota fictícia", clip.id);
});
