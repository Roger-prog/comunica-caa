import { inflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import type { jsPDF } from "jspdf";
import { summarizeActivity } from "./activityEvents";
import type { Comunicacao, PatientObservation } from "./database.types";
import { buildPatientReport, downloadPatientReport, patientReportFileName, type DetailedPatientReport } from "./patientReport";

const patient = { id: "patient-example", nome: "Ágata Gonçalves de São José" };
const period = { from: "2026-11-01", to: "2026-11-30" };
const emitted = new Date("2026-11-02T15:30:00.000Z");

function event(index: number, overrides: Partial<Comunicacao> = {}): Comunicacao {
  return {
    id: `event-${String(index).padStart(5, "0")}`,
    usuario_id: "guardian-example", crianca_id: patient.id,
    pictograma_id: index % 2 ? "agua" : "mais",
    rotulo: index % 2 ? "Água" : "Mais", categoria: "Necessidades",
    event_type: "symbol_selection", symbol_source: "catalog", arasaac_id: null,
    created_at: new Date(Date.parse("2026-11-01T12:00:00.000Z") + index * 60_000).toISOString(),
    ...overrides,
  };
}

function input(overrides: Partial<DetailedPatientReport> = {}): DetailedPatientReport {
  return { patient, period, events: [event(0), event(1)], generatedAt: emitted, ...overrides };
}

// Read actual generated PDF page streams, not jsPDF internal drawing calls.
function content(doc: jsPDF): string {
  const pdf = doc.output();
  return [...pdf.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map((match) => {
    const buffer = Buffer.from(match[1], "latin1");
    try { return inflateSync(buffer).toString("latin1"); }
    catch { return buffer.toString("latin1"); }
  }).join("\n");
}

describe("patientReport", () => {
  it("generates a real PDF with Portuguese text, period, timezone and every selected record", async () => {
    const doc = await buildPatientReport(input());
    expect(doc.output().startsWith("%PDF-")).toBe(true);
    expect(doc.output("arraybuffer").byteLength).toBeGreaterThan(1_000);
    expect(doc.getNumberOfPages()).toBe(1);
    const pdf = content(doc);
    expect(pdf).toContain("Ágata Gonçalves de São José");
    expect(pdf).toContain("01/11/2026 a 30/11/2026");
    expect(pdf).toContain("Horário de São Paulo");
    expect(pdf).toContain("01/11/2026, 09:00");
    expect(pdf).toContain("Água");
    expect(pdf).toContain("Mais");
    expect(pdf).not.toContain(patient.id);
    expect(pdf).not.toContain("guardian-example");
  });

  it("exports the full multipage history with repeated table headings and final record", async () => {
    const events = Array.from({ length: 150 }, (_, index) => event(index, {
      rotulo: index === 149 ? "Ultimo registro confirmado" : `Registro ${index + 1}`,
      categoria: "Atividades de comunicação e necessidades",
    }));
    const doc = await buildPatientReport(input({ events, patient: { ...patient, nome: "Ágata Gonçalves de São José e Albuquerque de Oliveira de Souza dos Santos" } }));
    const pages = doc.getNumberOfPages();
    expect(pages).toBeGreaterThan(2);
    const pdf = content(doc);
    expect(pdf).toContain("Ultimo registro confirmado");
    expect((pdf.match(/Data e hora/g) ?? []).length).toBe(pages);
    expect(pdf).toContain(`Página ${pages} de ${pages}`);
    expect(pdf).toContain("Atividades de");
    expect(events).toHaveLength(150);
  });

  it("creates an explicit empty-period report without invented activity", async () => {
    const doc = await buildPatientReport(input({ events: [] }));
    const pdf = content(doc);
    expect(pdf).toContain("Nenhum registro de comunicação no período selecionado.");
    expect(pdf).toContain("SELEÇÕES DE");
    expect(pdf).toContain("DIAS COM");
    expect(doc.getNumberOfPages()).toBe(1);
  });

  it("exports a complete played message and keeps previous and custom selections distinguishable", async () => {
    const doc = await buildPatientReport(input({ events: [
      event(1, { event_type: "legacy_symbol", symbol_source: null }),
      event(2, { event_type: "message_playback", symbol_source: null, pictograma_id: null, categoria: null, rotulo: "Eu quero tomar água agora." }),
      event(3, { symbol_source: "custom", pictograma_id: "custom-symbol", rotulo: "Minha garrafa" }),
    ] }));
    const pdf = content(doc);
    expect(pdf).toContain("Registro anterior");
    expect(pdf).toMatch(/\((Mensagem reproduzida|Mensagem\) Tj\s+T\* \(reproduzida)\) Tj/);
    expect(pdf).toContain("Eu quero tomar água agora.");
    expect(pdf).toContain("Minha garrafa");
    expect(pdf).toContain("Personalizado");
    expect(pdf).not.toContain("custom-symbol");
  });

  it("builds a compact aggregate report with professional observations and without the full table", async () => {
    const notes: PatientObservation[] = [{
      id: "note-example", patient_id: patient.id, patient_name: patient.nome,
      author_name: "Terapeuta de teste", author_category: "Terapeuta ocupacional",
      observation: "Texto de observação fictício.", created_at: "2026-11-02T15:00:00Z", updated_at: "2026-11-02T15:00:00Z",
      recording_id: "private-recording-example", recording_practice: "Água", recording_created_at: "2026-11-02T14:00:00Z", can_edit: true,
    }];
    const recorded = [event(0), event(1, { event_type: "legacy_symbol", symbol_source: null, created_at: "2026-11-02T15:00:00Z" })];
    const summary = summarizeActivity(recorded);
    expect(summary.daysWithRecords).toBe(2);
    expect(summary.byDay.size).toBe(1);
    const doc = await buildPatientReport({
      model: "summary", patient, period: { from: "2026-11-01", to: "2026-11-02" },
      summary, observations: notes, professional: { name: "Nome da emissão", category: "Fonoaudiólogo" }, generatedAt: emitted,
    });
    const pdf = content(doc);
    expect(doc.getNumberOfPages()).toBeLessThanOrEqual(3);
    expect(pdf).toContain("Relatório resumido");
    expect(pdf).toContain("Uso da prancha por dia");
    expect(pdf).toContain("Nome da emissão");
    expect(pdf).toContain("Terapeuta de teste");
    expect(pdf).toContain("02/11/2026, 11:00");
    expect(pdf).toContain("Os indicadores representam a utilização da prancha");
    expect(pdf).not.toContain("Registros individuais");
    expect(pdf).not.toContain("private-recording-example");
  });

  it("keeps the end of a long played message across PDF pages", async () => {
    const rotulo = `Início registrado ${"mensagem comprida para a prancha ".repeat(370)} Fim confirmado.`;
    const doc = await buildPatientReport(input({ events: [
      event(1, { event_type: "message_playback", symbol_source: null, pictograma_id: null, categoria: null, rotulo }),
    ] }));
    const renderedText = [...content(doc).matchAll(/\(([^)\n]*)\) Tj/g)]
      .map((match) => match[1]).join(" ");
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    expect(renderedText).toContain("Início registrado");
    expect(renderedText).toContain("Fim confirmado.");
    expect(renderedText.match(/mensagem comprida para a prancha/g)).toHaveLength(370);
  });

  it("uses São Paulo dates at period boundaries and does not silently hide rows", async () => {
    await expect(buildPatientReport(input({ events: [event(1, { created_at: "2026-11-01T02:59:59Z" })] }))).rejects.toThrow("fora do período");
    const doc = await buildPatientReport(input({ events: [event(1, { created_at: "2026-12-01T02:59:59Z" })] }));
    expect(content(doc)).toContain("30/11/2026, 23:59");
    await expect(buildPatientReport(input({ events: [event(1, { crianca_id: "other-patient" })] }))).rejects.toThrow("incompatíveis");
    await expect(buildPatientReport(input({ events: [event(1, { created_at: "invalid-date" })] }))).rejects.toThrow("incompatíveis");
  });

  it("rejects invalid periods and excessive reports rather than truncating", async () => {
    await expect(buildPatientReport(input({ period: { from: "2026-02-30", to: "2026-03-01" } }))).rejects.toThrow("período válido");
    await expect(buildPatientReport(input({ period: { from: "2026-11-30", to: "2026-11-01" } }))).rejects.toThrow("366 dias");
    await expect(buildPatientReport(input({ period: { from: "2020-01-01", to: "2026-11-01" } }))).rejects.toThrow("366 dias");
    await expect(buildPatientReport(input({ events: Array.from({ length: 10_001 }, () => event(1)) }))).rejects.toThrow("10.000 registros");
  });

  it("keeps the download filename free of patient identifiers and honors cancellation", async () => {
    expect(patientReportFileName(period)).toBe("comunica-relatorio-2026-11-01-a-2026-11-30.pdf");
    const controller = new AbortController();
    controller.abort();
    await expect(downloadPatientReport(input(), { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  });

  it("cancels before save when a view changes while the PDF dependencies load", async () => {
    const controller = new AbortController();
    const pending = downloadPatientReport(input(), { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });

  it("blocks the download if permission is lost during PDF generation", async () => {
    const beforeSave = vi.fn().mockRejectedValue(new Error("Vínculo revogado"));
    await expect(downloadPatientReport(input(), { beforeSave })).rejects.toThrow("Vínculo revogado");
    expect(beforeSave).toHaveBeenCalledOnce();
  });
});
