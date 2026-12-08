import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Comunicacao, Crianca } from "../lib/database.types";
import { summarizeActivity } from "../lib/activityEvents";
import { formatBrazilianDay } from "../lib/brazilianDates";
import { DEFAULT_BOARD_SETTINGS } from "../lib/patientBoardModel";
import { todayInSaoPaulo } from "../hooks/useProfessionalDashboard";
import { ProfessionalDashboard } from "./ProfessionalDashboard";

const service = vi.hoisted(() => ({
  listProfessionalPatients: vi.fn(),
  fetchPatientEvents: vi.fn(),
  fetchProfessionalActivitySummary: vi.fn(),
  fetchProfessionalHistoryPage: vi.fn(),
  fetchReportProfessional: vi.fn(),
  assertProfessionalPatientAccess: vi.fn(),
  redeemInvitation: vi.fn(),
  recordProfessionalActivity: vi.fn(),
  deleteProfessionalPatient: vi.fn(),
}));
const download = vi.hoisted(() => vi.fn());
const loadBoard = vi.hoisted(() => vi.fn());
vi.mock("../lib/professional", () => ({
  ...service,
  ProfessionalError: class ProfessionalError extends Error {},
}));
vi.mock("../lib/patientReport", () => ({ downloadPatientReport: download }));
vi.mock("../lib/patientBoard", () => ({ usePatientBoard: loadBoard }));
vi.mock("../lib/patientObservations", () => ({
  PatientObservationError: class PatientObservationError extends Error {},
  listPatientObservations: vi.fn().mockResolvedValue({ items: [], canWrite: false, hasOlder: false }),
  fetchReportObservations: vi.fn().mockResolvedValue([]),
  verifyReportObservations: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../lib/pronunciation", async (importOriginal) => ({
  ...await importOriginal<typeof import("../lib/pronunciation")>(),
  getRecordingSettings: vi.fn().mockResolvedValue({
    can_read: false, can_record: false, can_manage: false, retention_days: null,
  }),
}));
vi.mock("./PatientPhoto", () => ({
  PatientPhoto: ({ path }: { path: string }) => <span data-testid="scoped-photo">{path}</span>,
}));

const patients: Crianca[] = [
  {
    id: "patient-a",
    usuario_id: "guardian-a",
    nome: "Ana fictícia",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "patient-b",
    usuario_id: "guardian-b",
    nome: "Bruno fictício",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];
function events(patientId = "patient-a", count = 1): Comunicacao[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${patientId}-${index}`,
    usuario_id: "guardian",
    crianca_id: patientId,
    pictograma_id: "agua",
    rotulo: `Água ${index + 1}`,
    categoria: "Necessidades",
    event_type: "symbol_selection",
    symbol_source: "catalog",
    arasaac_id: null,
    created_at: `${todayInSaoPaulo()}T12:00:00-03:00`,
  }));
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((ok) => {
    resolve = ok;
  });
  return { promise, resolve };
}
async function loaded() {
  await screen.findByRole("heading", { name: "Ana fictícia" });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Exportar PDF" })).toBeEnabled(),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  service.listProfessionalPatients.mockResolvedValue(patients);
  service.fetchPatientEvents.mockImplementation(async (id: string) =>
    events(id),
  );
  service.fetchProfessionalActivitySummary.mockImplementation(async (id: string) => summarizeActivity(events(id)));
  service.fetchProfessionalHistoryPage.mockImplementation(async (id: string) => ({ events: events(id), hasOlder: false }));
  service.fetchReportProfessional.mockResolvedValue({ name: "Profissional de teste", category: "Fonoaudiólogo" });
  service.assertProfessionalPatientAccess.mockResolvedValue("professional-a");
  service.redeemInvitation.mockResolvedValue(undefined);
  download.mockResolvedValue(undefined);
  loadBoard.mockReturnValue({ board: null, status: "idle", error: null, reload: vi.fn() });
});

describe("ProfessionalDashboard", () => {
  it("accepts exactly six digits without losing leading zeroes and clears a successful invitation", async () => {
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await loaded();
    const code = screen.getByRole("textbox", { name: "Código do convite" });
    expect(code).toHaveAttribute("inputmode", "numeric");
    expect(code).toHaveAttribute("maxlength", "6");
    expect(
      screen.getByRole("button", { name: "Vincular paciente" }),
    ).toBeDisabled();
    fireEvent.change(code, { target: { value: "001234" } });
    fireEvent.click(screen.getByRole("button", { name: "Vincular paciente" }));
    await screen.findByText("Paciente vinculado. A lista foi atualizada.");
    expect(service.redeemInvitation).toHaveBeenCalledExactlyOnceWith("001234");
    expect(code).toHaveValue("");
    expect(service.listProfessionalPatients).toHaveBeenCalledTimes(2);
  });

  it("paginates the on-screen table while exporting every event from the selected period", async () => {
    const rows = events("patient-a", 102);
    service.fetchPatientEvents.mockResolvedValue(rows);
    service.fetchProfessionalHistoryPage.mockResolvedValueOnce({ events: rows.slice(0, 100), hasOlder: true })
      .mockResolvedValueOnce({ events: rows.slice(100), hasOlder: false });
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await loaded();
    expect(service.fetchPatientEvents).not.toHaveBeenCalled();
    expect(service.fetchProfessionalHistoryPage).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: "Tipo de relatório" })).toHaveValue("summary");
    fireEvent.change(screen.getByRole("combobox", { name: "Visualização do acompanhamento" }), { target: { value: "records" } });
    const table = await screen.findByRole("table", {
      name: "Comunicações de Ana fictícia",
    });
    expect(within(table).getAllByRole("row")).toHaveLength(101);
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    const next = await screen.findByRole("table", { name: "Comunicações de Ana fictícia" });
    expect(within(next).getAllByRole("row")).toHaveLength(3);
    expect(service.fetchProfessionalHistoryPage.mock.calls[1][4]).toEqual(rows[99]);
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo de evento" }), { target: { value: "legacy_symbol" } });
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar símbolos e mensagens" }), { target: { value: "Água" } });
    await waitFor(() => expect(service.fetchProfessionalHistoryPage).toHaveBeenLastCalledWith("patient-a", expect.anything(), "legacy_symbol", "Água", undefined, expect.any(AbortSignal)));
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo de relatório" }), { target: { value: "detailed" } });
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await screen.findByText("Relatório PDF exportado.");
    expect(service.fetchPatientEvents).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledWith(
      expect.objectContaining({
        patient: { id: "patient-a", nome: "Ana fictícia" },
        events: rows,
      }),
      { signal: expect.any(AbortSignal), beforeSave: expect.any(Function) },
    );
    expect(download.mock.calls[0][0].events).toHaveLength(102);
  });

  it("shows private imagery only with patient board authorization while retaining linked history", async () => {
    const privatePhoto = "patient-a/photo-private.jpg";
    const selected = {
      ...events()[0],
      pictograma_id: "custom-private",
      rotulo: "Minha garrafa",
      symbol_source: "custom" as const,
    };
    service.listProfessionalPatients.mockResolvedValueOnce([{ ...patients[0], board_access: true }]);
    service.fetchProfessionalHistoryPage.mockResolvedValue({ events: [selected], hasOlder: false });
    loadBoard.mockImplementation((id: string | null, _: string, enabled: boolean) => ({
      status: enabled && id === "patient-a" ? "ready" : "idle",
      board: enabled && id === "patient-a" ? {
        settings: DEFAULT_BOARD_SETTINGS,
        settingsVersion: 1,
        overrides: [],
        symbols: [{
          id: selected.pictograma_id, crianca_id: "patient-a",
          label: selected.rotulo, speech_text: selected.rotulo, categories: ["necessidades"],
          image_path: privatePhoto, arasaac_id: null, hidden: true,
        }],
      } : null,
      error: null,
      reload: vi.fn(),
    }));
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await loaded();
    fireEvent.change(screen.getByRole("combobox", { name: "Visualização do acompanhamento" }), { target: { value: "records" } });
    expect(await screen.findByTestId("scoped-photo")).toHaveTextContent(privatePhoto);
    expect(loadBoard).toHaveBeenCalledWith("patient-a", "professional-a", true);
    fireEvent.click(screen.getByRole("button", { name: "Atualizar pacientes" }));
    await loaded();
    expect(await screen.findByText("Minha garrafa")).toBeInTheDocument();
    expect(screen.queryByTestId("scoped-photo")).not.toBeInTheDocument();
  });

  it("keeps the patient board open while selections are recorded", async () => {
    service.listProfessionalPatients.mockResolvedValue([{ ...patients[0], board_access: true }]);
    service.recordProfessionalActivity.mockResolvedValue(undefined);
    loadBoard.mockReturnValue({
      status: "ready", error: null, reload: vi.fn(),
      board: { settings: DEFAULT_BOARD_SETTINGS, settingsVersion: 1, overrides: [], symbols: [] },
    });
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Usar prancha" }));
    for (const name of ["Eu", "Você"]) fireEvent.click(await screen.findByRole("button", { name: `Falar ${name}` }));
    await waitFor(() => expect(service.recordProfessionalActivity).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(service.fetchProfessionalActivitySummary.mock.calls.length).toBeGreaterThan(1));
    expect(screen.getByRole("button", { name: "Fechar prancha" })).toBeInTheDocument();
    expect(service.listProfessionalPatients).toHaveBeenCalledTimes(1);
  });

  it("deletes only a patient created by the professional, after confirmation", async () => {
    service.listProfessionalPatients.mockResolvedValue([{ ...patients[0], usuario_id: "professional-a" }, patients[1]]);
    service.deleteProfessionalPatient.mockResolvedValue(undefined);
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Excluir paciente" }));
    expect(service.deleteProfessionalPatient).not.toHaveBeenCalled();
    service.listProfessionalPatients.mockResolvedValue([patients[1]]);
    fireEvent.click(screen.getByRole("button", { name: "Excluir definitivamente" }));
    await screen.findByRole("heading", { name: patients[1].nome });
    expect(service.deleteProfessionalPatient).toHaveBeenCalledWith("patient-a", "Ana fictícia");
    expect(screen.queryByRole("button", { name: "Excluir paciente" })).not.toBeInTheDocument();
  });

  it("aborts a pending export when dates change and never downloads the old period", async () => {
    const pending = deferred<ReturnType<typeof summarizeActivity>>();
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await loaded();
    service.fetchProfessionalActivitySummary.mockReturnValueOnce(pending.promise);
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await screen.findByRole("button", { name: "Preparando PDF…" });
    const signal = service.fetchProfessionalActivitySummary.mock.calls[1][2] as AbortSignal;
    fireEvent.change(screen.getByLabelText("Data inicial"), {
      target: { value: formatBrazilianDay(todayInSaoPaulo()) },
    });
    expect(signal.aborted).toBe(true);
    await act(async () => pending.resolve(summarizeActivity(events())));
    expect(download).not.toHaveBeenCalled();
    expect(
      screen.queryByText("Relatório PDF exportado."),
    ).not.toBeInTheDocument();
  });

  it("propagates cancellation to PDF creation when the selected patient changes", async () => {
    const pending = deferred<void>();
    download.mockReturnValueOnce(pending.promise);
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    const signal = download.mock.calls[0][1].signal as AbortSignal;
    fireEvent.click(screen.getByRole("button", { name: "Bruno fictício" }));
    expect(signal.aborted).toBe(true);
    await act(async () => pending.resolve());
    expect(
      screen.queryByText("Relatório PDF exportado."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Bruno fictício" }),
    ).toBeInTheDocument();
  });

  it("checks the current link again before the generated PDF can be saved", async () => {
    download.mockImplementationOnce(async (_report, { beforeSave }) => beforeSave());
    service.assertProfessionalPatientAccess.mockRejectedValueOnce(new Error("revoked"));
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível exportar");
    expect(service.assertProfessionalPatientAccess).toHaveBeenCalledWith("patient-a", expect.any(AbortSignal));
    expect(screen.queryByText("Relatório PDF exportado.")).not.toBeInTheDocument();
  });

  it("blocks export when the history cannot be loaded without exposing diagnostics", async () => {
    service.fetchProfessionalActivitySummary.mockRejectedValueOnce(
      new Error("private_sql_diagnostic"),
    );
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await screen.findByRole("heading", { name: "Ana fictícia" });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar",
    );
    expect(screen.getByRole("button", { name: "Exportar PDF" })).toBeDisabled();
    expect(screen.queryByText(/private_sql/)).not.toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();
  });

  it("does not query or export an invalid calendar range", async () => {
    render(<ProfessionalDashboard userId="professional-a" preview={false} />);
    await loaded();
    const before = service.fetchPatientEvents.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Data inicial"), {
      target: { value: "01/01/2019" },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("2020");
    expect(screen.getByRole("button", { name: "Exportar PDF" })).toBeDisabled();
    expect(service.fetchPatientEvents).toHaveBeenCalledTimes(before);
  });

  it("offers fictitious preview patients and a PDF without database access", async () => {
    render(<ProfessionalDashboard userId={null} preview />);
    await screen.findByRole("heading", { name: "Ana (demonstração)" });
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Exportar PDF" }),
      ).toBeEnabled(),
    );
    expect(
      screen.getByRole("textbox", { name: "Código do convite" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Vincular paciente" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await screen.findByText("Relatório PDF exportado.");
    expect(download.mock.calls[0][0]).toMatchObject({ model: "summary", summary: { selections: 2, daysWithRecords: 1 } });
    expect(service.listProfessionalPatients).not.toHaveBeenCalled();
    expect(service.fetchPatientEvents).not.toHaveBeenCalled();
    expect(service.redeemInvitation).not.toHaveBeenCalled();
  });
});
