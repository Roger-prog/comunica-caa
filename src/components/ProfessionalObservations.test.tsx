import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { PatientObservation } from "../lib/database.types";
import { deletePatientObservation, listPatientObservations, savePatientObservation } from "../lib/patientObservations";
import { ProfessionalObservations } from "./ProfessionalObservations";

vi.mock("../lib/patientObservations", () => ({
  listPatientObservations: vi.fn(),
  savePatientObservation: vi.fn(),
  deletePatientObservation: vi.fn(),
}));

const observation: PatientObservation = {
  id: "note-1",
  patient_name: "Paciente fictício",
  author_name: "Profissional fictício",
  observation: "Observação inicial",
  created_at: "2026-11-10T14:00:00Z",
  updated_at: "2026-11-10T14:00:00Z",
  recording_practice: null,
  recording_created_at: null,
  can_edit: true,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listPatientObservations).mockResolvedValue({ items: [], canWrite: true, hasOlder: false });
});

it("lets an authorized professional create, update and delete a board observation", async () => {
  render(<ProfessionalObservations patientId="patient-1" revision={0} />);
  fireEvent.click(await screen.findByRole("button", { name: "Adicionar observação sobre a prancha" }));
  const input = screen.getByRole("textbox", { name: "Observação sobre o acompanhamento" });
  expect(input).toHaveFocus();
  fireEvent.change(input, { target: { value: "  Observação inicial " } });
  vi.mocked(listPatientObservations).mockResolvedValue({ items: [observation], canWrite: true, hasOlder: false });
  fireEvent.click(screen.getByRole("button", { name: "Salvar observação" }));
  expect(savePatientObservation).toHaveBeenCalledWith("patient-1", null, "Observação inicial");
  expect(await screen.findByText("Observação salva.")).toBeInTheDocument();
  expect(await screen.findByText("Observação inicial", { selector: "p" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Editar observação" }));
  expect(screen.getByRole("textbox")).toHaveValue(observation.observation);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Texto editado" } });
  vi.mocked(listPatientObservations).mockResolvedValue({
    items: [{ ...observation, observation: "Texto editado", updated_at: "2026-11-11T14:00:00Z" }],
    canWrite: true, hasOlder: false,
  });
  fireEvent.click(screen.getByRole("button", { name: "Salvar observação" }));
  expect(savePatientObservation).toHaveBeenLastCalledWith("patient-1", observation.id, "Texto editado");
  expect(await screen.findByText("Texto editado", { selector: "p" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Excluir observação" }));
  expect(deletePatientObservation).not.toHaveBeenCalled();
  const confirm = screen.getByRole("group", { name: "Confirmar exclusão da observação" });
  vi.mocked(listPatientObservations).mockResolvedValue({ items: [], canWrite: true, hasOlder: false });
  fireEvent.click(within(confirm).getByRole("button", { name: "Confirmar exclusão" }));
  expect(deletePatientObservation).toHaveBeenCalledWith("patient-1", observation.id);
  expect(await screen.findByText("Observação excluída.")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText("Texto editado")).not.toBeInTheDocument());
});

it("shows the patient, author and related recording to an authorized reader without editing controls", async () => {
  vi.mocked(listPatientObservations).mockResolvedValue({
    items: [{
      ...observation, can_edit: false, recording_practice: "Água", recording_created_at: "2026-11-09T15:00:00Z",
    }], canWrite: false, hasOlder: false,
  });
  render(<ProfessionalObservations patientId="patient-1" revision={0} />);
  const section = screen.getByRole("region", { name: "Observações profissionais" });
  expect(await within(section).findByText(observation.author_name)).toBeInTheDocument();
  expect(within(section).getByText(/Paciente fictício/)).toBeInTheDocument();
  expect(within(section).getByText(/Gravação de Água/)).toBeInTheDocument();
  expect(within(section).queryByRole("button", { name: /Editar|Excluir|Adicionar/ })).not.toBeInTheDocument();
});
