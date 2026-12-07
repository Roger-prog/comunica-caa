import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { activityInPeriod, dailyActivity, nextActivitySession, recentActivityPeriod, summarizeActivity, todayInSaoPaulo } from "../lib/activityEvents";
import type { Comunicacao } from "../lib/database.types";
import { HourlyActivityChart, Evolution, History } from "./ActivityViews";

const { fetchSummary, fetchHistory } = vi.hoisted(() => ({ fetchSummary: vi.fn(), fetchHistory: vi.fn() }));
vi.mock("../lib/history", () => ({ fetchHistoryPage: fetchHistory, fetchActivitySummary: fetchSummary }));

function dateInPeriod(daysAgo = 0) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString();
}

function event(
  id: string,
  overrides: Partial<Comunicacao> = {},
): Comunicacao {
  return {
    id,
    usuario_id: "guardian",
    crianca_id: "patient",
    pictograma_id: "agua",
    rotulo: "Água",
    categoria: "Necessidades",
    event_type: "symbol_selection",
    symbol_source: "catalog",
    arasaac_id: null,
    created_at: dateInPeriod(),
    ...overrides,
  };
}

const customSelection = () => event("custom", {
  pictograma_id: "custom-photo",
  rotulo: "Água",
  categoria: "Alimentos",
  symbol_source: "custom",
});

const playedMessage = () => event("message", {
  pictograma_id: null,
  rotulo: "Eu quero beber água",
  categoria: null,
  event_type: "message_playback",
  symbol_source: null,
});

describe("History", () => {
  it("groups sessions without losing repeated messages or assigning a session to older records", () => {
    const [first, second, legacy] = [
      { ...playedMessage(), id: "first", session_id: "session" },
      { ...playedMessage(), id: "second", session_id: "session" },
      event("legacy", { rotulo: "Registro antigo" }),
    ];
    render(<History events={[first, second, legacy]} loading={false} onBoard={vi.fn()} />);
    expect(screen.getAllByText(first.rotulo)).toHaveLength(2);
    const view = screen.getByRole("combobox", { name: "Visualização" });
    fireEvent.change(view, { target: { value: "session" } });
    expect(screen.getAllByText(first.rotulo)).toHaveLength(2);
    expect(screen.getByText("Registros sem sessão identificada")).toBeInTheDocument();
    expect(screen.getByText("Registro antigo")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo de evento" }), { target: { value: "message_playback" } });
    expect(screen.queryByText("Registro antigo")).not.toBeInTheDocument();
    expect(screen.getAllByText(first.rotulo)).toHaveLength(2);
  });

  it("creates a different session after thirty minutes without activity", () => {
    const first = nextActivitySession(undefined, 1000);
    const continuation = nextActivitySession(first, first.lastAt + 29 * 60_000);
    expect(continuation.id).toBe(first.id);
    expect(nextActivitySession(continuation, continuation.lastAt + 30 * 60_000).id).not.toBe(first.id);
  });

  it("uses ARASAAC art for known historical symbols and filters full message text by type", () => {
    const { container } = render(<History events={[event("official"), customSelection(), playedMessage()]} loading={false} onBoard={vi.fn()} />);
    const list = screen.getByRole("region", { name: "Registros de comunicação" });
    expect(container.querySelector('img[src^="/pictograms/"]')).toBeInTheDocument();
    expect(within(list).getByText(/Personalizado/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo de evento" }), { target: { value: "message_playback" } });
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar no histórico" }), { target: { value: "beber agua" } });
    expect(within(list).getByText("Eu quero beber água")).toBeInTheDocument();
    expect(within(list).queryByText("Água")).not.toBeInTheDocument();
  });

  it("retains labels for previous records and deleted custom symbols while a public snapshot stays visible", () => {
    const previous = event("legacy", {
      event_type: "legacy_symbol",
      symbol_source: null,
      pictograma_id: "removed-legacy",
      rotulo: "Símbolo anterior",
    });
    const withPublicImage = event("archived-image", {
      pictograma_id: "removed-custom",
      symbol_source: "custom",
      rotulo: "Imagem escolhida",
      arasaac_id: 2372,
    });
    const { container } = render(<History events={[previous, customSelection(), withPublicImage]} loading={false} onBoard={vi.fn()} />);
    expect(screen.getByText("Símbolo anterior")).toBeInTheDocument();
    expect(screen.getByText(/Registro anterior/)).toBeInTheDocument();
    expect(screen.getByText("Imagem escolhida")).toBeInTheDocument();
    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(container.querySelector("img")).toHaveAttribute("src", "/pictograms/2372.png");
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo de evento" }), { target: { value: "symbol_selection" } });
    expect(screen.queryByText("Símbolo anterior")).not.toBeInTheDocument();
  });

  it("applies search, type, periods, and pagination to the selected patient query", async () => {
    const recent = event("recent");
    fetchHistory.mockClear().mockResolvedValue({ events: [], hasOlder: false });
    render(<History events={[]} loading={false} onBoard={vi.fn()} patientId="patient-a" />);
    await waitFor(() => expect(fetchHistory).toHaveBeenLastCalledWith(
      "patient-a", null, "all", "", undefined, expect.any(AbortSignal),
    ));

    const period = screen.getByRole("combobox", { name: "Período do histórico" });
    for (const days of [1, 7, 30, 90]) {
      fireEvent.change(period, { target: { value: String(days) } });
      await waitFor(() => expect(fetchHistory).toHaveBeenLastCalledWith(
        "patient-a", recentActivityPeriod(days), "all", "", undefined, expect.any(AbortSignal),
      ));
    }

    fireEvent.change(period, { target: { value: "custom" } });
    const today = todayInSaoPaulo();
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: today } });
    fireEvent.change(screen.getByLabelText("Data final"), { target: { value: "2020-01-01" } });
    expect(screen.getByRole("alert")).toHaveTextContent("A data inicial deve ser anterior");
    fireEvent.change(screen.getByLabelText("Data final"), { target: { value: today } });
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo de evento" }), { target: { value: "symbol_selection" } });
    fetchHistory.mockImplementation((_patient, _dates, _type, _search, cursor) => Promise.resolve(
      cursor ? { events: [event("older", { rotulo: "Suco vermelho" })], hasOlder: false }
        : { events: [recent], hasOlder: true },
    ));
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar no histórico" }), { target: { value: "suco" } });
    fireEvent.click(await screen.findByRole("button", { name: "Carregar registros anteriores" }));
    expect(screen.getByRole("button", { name: "Carregar registros anteriores" })).toBeDisabled();
    expect(await screen.findByText("Suco vermelho")).toBeInTheDocument();
    expect(fetchHistory).toHaveBeenLastCalledWith(
      "patient-a", { from: today, to: today }, "symbol_selection", "suco", recent, expect.any(AbortSignal),
    );
    expect(screen.queryByRole("button", { name: "Carregar registros anteriores" })).not.toBeInTheDocument();
  });
});

describe("Evolution", () => {
  it("counts confirmed selections, full messages, and different IDs when labels match", () => {
    const rows = [
      event("official"),
      customSelection(),
      playedMessage(),
      playedMessage(), // repeated delivery of the same event ID
      event("previous", { created_at: dateInPeriod(14) }),
      event("legacy", { event_type: "legacy_symbol", symbol_source: null }),
    ];
    render(<Evolution events={rows} onBoard={vi.fn()} />);
    expect(screen.getByText("Seleções de símbolos").closest("div")).toHaveTextContent("2");
    expect(screen.getByText("Mensagens reproduzidas").closest("div")).toHaveTextContent("1");
    expect(screen.getByText("Símbolos diferentes utilizados").closest("div")).toHaveTextContent("2");
    expect(screen.getByRole("heading", { name: "Uso da prancha por dia" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Período" }), { target: { value: "30" } });
    expect(screen.getByText("Seleções de símbolos").closest("div")).toHaveTextContent("3");
  });

  it("loads the full authenticated range, cancels an old patient request and validates custom periods", async () => {
    let resolveFirst!: (summary: ReturnType<typeof summarizeActivity>) => void;
    const first = new Promise<ReturnType<typeof summarizeActivity>>((resolve) => { resolveFirst = resolve; });
    const full = { ...summarizeActivity([]), selections: 515 };
    const recent = [event("recent")];
    fetchSummary.mockClear().mockReturnValueOnce(first).mockResolvedValue(full);
    const onBoard = vi.fn();
    const { rerender } = render(<Evolution patientId="patient-a" events={recent} onBoard={onBoard} />);
    const signal = fetchSummary.mock.calls[0][2] as AbortSignal;
    rerender(<Evolution patientId="patient-b" events={recent} onBoard={onBoard} />);
    expect(signal.aborted).toBe(true);
    await waitFor(() => expect(screen.getByText("Seleções de símbolos").closest("div")).toHaveTextContent("515"));
    await act(async () => resolveFirst(summarizeActivity([event("old-patient", { rotulo: "Registro de outro paciente" })])));
    expect(screen.queryByText("Registro de outro paciente")).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: "Período" }), { target: { value: "custom" } });
    const today = todayInSaoPaulo();
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: today } });
    await waitFor(() => expect(fetchSummary).toHaveBeenLastCalledWith("patient-b", { from: today, to: today }, expect.any(AbortSignal)));
    const beforeInvalidRange = fetchSummary.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Data final"), { target: { value: "2020-01-01" } });
    expect(screen.getByRole("alert")).toHaveTextContent("A data inicial deve ser anterior");
    expect(fetchSummary).toHaveBeenCalledTimes(beforeInvalidRange);
  });

  it("groups São Paulo dates at midnight without omitting zero-activity days", () => {
    const period = { from: "2026-11-01", to: "2026-11-03" };
    const rows = [
      event("outside", { created_at: "2026-11-01T02:59:59Z" }),
      event("selection", { created_at: "2026-11-01T03:00:00Z" }),
      { ...playedMessage(), created_at: "2026-11-04T02:59:59Z" },
    ];
    const { byDay } = summarizeActivity(activityInPeriod(rows, period));
    expect(dailyActivity(period, byDay)).toEqual([
      { day: "2026-11-01", selections: 1, messages: 0 },
      { day: "2026-11-02", selections: 0, messages: 0 },
      { day: "2026-11-03", selections: 0, messages: 1 },
    ]);
  });

  it("shows the hours of use for every word and for a chosen word", () => {
    const at = (id: string, hour: number, word: string) => event(id, {
      created_at: new Date(Date.UTC(2026, 10, 2, hour + 3, 30)).toISOString(), rotulo: word, pictograma_id: word,
    });
    const { hours, words } = summarizeActivity([at("a", 0, "Dormir"), at("b", 8, "Água"), at("c", 8, "Água"), at("d", 12, "Comer")]);
    expect(hours).toEqual([[0, 1], [8, 2], [12, 1]]);
    render(<HourlyActivityChart hours={hours} words={words} />);
    expect(screen.getByRole("status")).toHaveTextContent("Horário de maior uso: 8h.");
    const dormir = words.find((word) => word.label === "Dormir")!;
    fireEvent.change(screen.getByLabelText("Palavra"), { target: { value: dormir.id } });
    expect(screen.getByRole("status")).toHaveTextContent("Horário de maior uso de “Dormir”: 0h.");
  });
});
