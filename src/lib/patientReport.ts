import type { jsPDF } from "jspdf";
import {
  activityDateTime, dailyActivity, eventTypeLabel, summarizeActivity, todayInSaoPaulo,
  type ActivityPeriod, type ActivitySummary,
} from "./activityEvents";
import { formatBrazilianDay } from "./brazilianDates";
import type { Comunicacao, PatientObservation } from "./database.types";

export type PatientReportPeriod = ActivityPeriod;
export type ReportModel = "summary" | "detailed";

type ReportBase = {
  patient: { id: string; nome: string };
  period: PatientReportPeriod;
  generatedAt?: Date;
  professional?: { name: string; category: string | null } | null;
  observations?: readonly PatientObservation[];
};
export type DetailedPatientReport = ReportBase & { model?: "detailed"; events: readonly Comunicacao[] };
export type PatientReportInput = DetailedPatientReport | (ReportBase & { model: "summary"; summary: ActivitySummary });

const MAX_REPORT_EVENTS = 10_000;
const CLINICAL_FOOTER = "Os indicadores representam a utilização da prancha de comunicação e não constituem, isoladamente, uma avaliação da evolução clínica ou comunicativa do paciente.";
const brand = [108, 72, 160] as const;
const lilac = [216, 199, 237] as const;
const ink = [46, 41, 55] as const;
const muted = [100, 95, 110] as const;
const rule = [229, 221, 238] as const;
const number = new Intl.NumberFormat("pt-BR");

function text(value: string): string {
  return value.normalize("NFC")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\x20-\x7e\u00a0-\u00ff]/gu, " ")
    .replace(/\s+/g, " ").trim();
}

function validDay(value: string): number {
  const time = Date.parse(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== value) {
    throw new Error("Selecione um período válido.");
  }
  return time;
}

function validate(input: PatientReportInput) {
  const start = validDay(input.period.from);
  const end = validDay(input.period.to);
  if (input.period.from < "2020-01-01" || start > end || (end - start) / 86_400_000 + 1 > 366) {
    throw new Error("Selecione um período de até 366 dias, a partir de 2020.");
  }
  const patientName = text(input.patient.nome);
  if (!input.patient.id || !patientName || input.patient.nome.trim().length > 80) {
    throw new Error("Os dados do paciente não são válidos para o relatório.");
  }
  const generatedAt = input.generatedAt ?? new Date();
  if (!Number.isFinite(generatedAt.getTime())) throw new Error("A data de emissão é inválida.");

  const events = input.model === "summary" ? [] : input.events;
  if (events.length > MAX_REPORT_EVENTS) {
    throw new Error("O período contém mais de 10.000 registros. Reduza o período para exportar todos os dados.");
  }

  function verifyDate(patientId: string, timestamp: string) {
    const date = new Date(timestamp);
    if (patientId !== input.patient.id || !Number.isFinite(date.getTime())) {
      throw new Error("Há registros incompatíveis com o paciente selecionado.");
    }
    const day = todayInSaoPaulo(date);
    if (day < input.period.from || day > input.period.to) {
      throw new Error("Há registros fora do período selecionado. Atualize os dados antes de exportar.");
    }
  }

  events.forEach((event) => verifyDate(event.crianca_id, event.created_at));
  input.observations?.forEach((note) => verifyDate(note.patient_id, note.created_at));
  return { patientName, generatedAt, events };
}

export function patientReportFileName(period: PatientReportPeriod, model: ReportModel = "detailed"): string {
  validDay(period.from);
  validDay(period.to);
  const suffix = model === "summary" ? "-resumido" : "";
  return "comunica-relatorio" + suffix + "-" + period.from + "-a-" + period.to + ".pdf";
}

export async function buildPatientReport(input: PatientReportInput): Promise<jsPDF> {
  const { patientName, generatedAt, events } = validate(input);
  const [{ jsPDF: Pdf }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new Pdf({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const brief = input.model === "summary";
  const modelName = brief ? "Relatório resumido" : "Relatório detalhado";
  const summary = input.model === "summary" ? input.summary : summarizeActivity(events);
  const periodLabel = formatBrazilianDay(input.period.from) + " a " + formatBrazilianDay(input.period.to);
  const margin = 18;
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const usable = width - margin * 2;
  const bottom = height - 23;

  doc.setProperties({ title: modelName, subject: "Utilização da prancha de comunicação", author: "Comunica - CAA" });
  doc.setCreationDate(generatedAt);

  function header() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(...brand);
    doc.text("Comunica - CAA", margin, 21);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...muted);
    doc.text(modelName, margin, 28);
    doc.setDrawColor(...rule);
    doc.line(margin, 33, width - margin, 33);
  }

  function heading(title: string, y: number, x = margin) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...ink);
    doc.text(title, x, y);
    doc.setFont("helvetica", "normal");
  }

  header();
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text("PACIENTE", margin, 41);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...ink);
  const nameLines = doc.splitTextToSize(patientName, usable) as string[];
  doc.text(nameLines, margin, 47);
  let y = 51 + nameLines.length * 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text("PERÍODO", margin, y);
  doc.text("EMITIDO EM", width - margin, y, { align: "right" });
  doc.setFontSize(9);
  doc.setTextColor(...ink);
  doc.text(periodLabel, margin, y + 5);
  doc.text(activityDateTime.format(generatedAt), width - margin, y + 5, { align: "right" });
  y += 11;
  const professionalName = text(input.professional?.name ?? "");
  if (professionalName) {
    const professionalCategory = text(input.professional?.category ?? "");
    const lines = doc.splitTextToSize(
      "Profissional responsável pela emissão: " + professionalName + (professionalCategory ? " (" + professionalCategory + ")" : ""),
      usable,
    ) as string[];
    doc.text(lines, margin, y);
    y += lines.length * 4.5;
  }
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text("Horário de São Paulo", margin, y);
  y += 6;

  const cards = [
    ["SELEÇÕES DE\nSÍMBOLOS", summary.selections], ["MENSAGENS\nREPRODUZIDAS", summary.messages],
    ["SÍMBOLOS\nDISTINTOS", summary.symbols], ["CATEGORIAS\nUTILIZADAS", summary.categories],
    ["DIAS COM\nREGISTROS", summary.daysWithRecords],
  ] as const;
  const cardGap = 3;
  const cardWidth = (usable - 4 * cardGap) / cards.length;
  cards.forEach(([label, count], index) => {
    const x = margin + index * (cardWidth + cardGap);
    doc.setFillColor(246, 241, 251);
    doc.roundedRect(x, y, cardWidth, 21, 2, 2, "F");
    doc.setFontSize(7);
    doc.setTextColor(...muted);
    doc.text(label, x + 3, y + 5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...brand);
    doc.text(number.format(count), x + 3, y + 17);
    doc.setFont("helvetica", "normal");
  });
  y += 30;

  if (summary.byDay.size) {
    const measurements = dailyActivity(input.period, summary.byDay);
    const interval = Math.ceil(measurements.length / 30);
    const groups: { selections: number; messages: number }[] = [];
    for (let index = 0; index < measurements.length; index += interval) {
      const days = measurements.slice(index, index + interval);
      groups.push({
        selections: days.reduce((sum, day) => sum + day.selections, 0),
        messages: days.reduce((sum, day) => sum + day.messages, 0),
      });
    }
    heading(interval === 1 ? "Uso da prancha por dia" : "Uso da prancha em intervalos de até " + interval + " dias", y);
    doc.setFontSize(8);
    doc.setTextColor(...ink);
    doc.setFillColor(...brand);
    doc.rect(margin, y + 5, 3, 3, "F");
    doc.text("Seleções de símbolos", margin + 5, y + 7.5);
    doc.setDrawColor(...brand);
    doc.setFillColor(...lilac);
    doc.rect(margin + 43, y + 5, 3, 3, "FD");
    doc.text("Mensagens reproduzidas", margin + 48, y + 7.5);

    const peak = Math.max(1, ...groups.flatMap((row) => [row.selections, row.messages]));
    const chartX = margin + 14;
    const chartWidth = usable - 16;
    const chartHeight = 30;
    const chartBottom = y + 44;
    const step = chartWidth / groups.length;
    const barWidth = Math.min(step * 0.32, 7);
    doc.setDrawColor(...rule);
    doc.setTextColor(...muted);
    doc.text(number.format(peak), chartX - 2, chartBottom - chartHeight + 1, { align: "right" });
    doc.text("0", chartX - 2, chartBottom + 1, { align: "right" });
    doc.line(chartX, chartBottom - chartHeight, chartX + chartWidth, chartBottom - chartHeight);
    doc.line(chartX, chartBottom, chartX + chartWidth, chartBottom);
    groups.forEach(({ selections, messages }, index) => {
      const center = chartX + (index + 0.5) * step;
      const a = chartHeight * selections / peak;
      const b = chartHeight * messages / peak;
      doc.setFillColor(...brand);
      if (a) doc.rect(center - barWidth - 0.25, chartBottom - a, barWidth, a, "F");
      doc.setDrawColor(...brand);
      doc.setFillColor(...lilac);
      if (b) doc.rect(center + 0.25, chartBottom - b, barWidth, b, "FD");
    });
    doc.text(formatBrazilianDay(input.period.from), chartX, chartBottom + 5);
    if (input.period.to !== input.period.from) {
      doc.text(formatBrazilianDay(input.period.to), width - margin, chartBottom + 5, { align: "right" });
    }
    y = chartBottom + 15;
  } else {
    doc.setFontSize(9);
    doc.setTextColor(...muted);
    doc.text("Nenhum registro de seleção ou reprodução confirmado no período.", margin, y);
    y += 9;
  }

  if (summary.legacy) {
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    const legacyLabel = summary.legacy === 1 ? " registro anterior" : " registros anteriores";
    doc.text(number.format(summary.legacy) + legacyLabel + " sem tipo confirmado. Consulte o relatório detalhado.", margin, y);
    y += 8;
  }

  const chartColumn = (usable - 8) / 2;
  function ranking(title: string, rows: { label: string; count: number }[], x: number, top: number) {
    heading(title, top, x);
    if (!rows.length) {
      doc.setFontSize(8);
      doc.setTextColor(...muted);
      doc.text("Sem dados no período.", x, top + 6);
      return top + 12;
    }
    const max = rows[0].count;
    let lineY = top + 7;
    for (const row of rows) {
      doc.setFontSize(8);
      doc.setTextColor(...ink);
      const lines = doc.splitTextToSize(text(row.label) || "-", chartColumn - 22) as string[];
      doc.text(lines, x, lineY);
      doc.text(number.format(row.count), x + chartColumn, lineY, { align: "right" });
      lineY += lines.length * 3.8;
      doc.setFillColor(...brand);
      doc.rect(x, lineY - 1, chartColumn * row.count / max, 1.5, "F");
      lineY += 5;
    }
    return lineY;
  }
  if (summary.top.length || summary.byCategory.length) {
    y = Math.max(
      ranking("Símbolos mais utilizados", summary.top.map((row) => ({
        ...row, label: row.label + (row.custom ? " (personalizado)" : ""),
      })), margin, y),
      ranking("Categorias mais utilizadas", summary.byCategory.slice(0, 6).map(([label, count]) => ({ label, count })), margin + chartColumn + 8, y),
    ) + 5;
  }

  function tableTitle(title: string, firstRow?: string[], widths?: number[]) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    const lines = firstRow && widths ? Math.max(...firstRow.map((cell, index) =>
      (doc.splitTextToSize(cell, widths[index] - 6) as string[]).length,
    )) : 1;
    const firstRowSpace = Math.min(bottom - 58, 24 + lines * 3.6);
    if (y + firstRowSpace > bottom) {
      doc.addPage();
      y = 58;
    }
    heading(title, y);
    y += 4;
  }

  const tableSettings = {
    margin: { left: margin, right: margin, top: 54, bottom: 23 },
    theme: "striped" as const,
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 3, overflow: "linebreak" as const, textColor: [...ink] as [number, number, number] },
    headStyles: { fillColor: [...brand] as [number, number, number], textColor: 255, fontStyle: "bold" as const },
    alternateRowStyles: { fillColor: [250, 247, 253] as [number, number, number] },
    rowPageBreak: "avoid" as const,
    showHead: "everyPage" as const,
  };
  const notes = input.observations ?? [];
  if (notes.length) {
    const rows = notes.map((note) => {
      const details = [note.observation.split(/\r?\n/).map(text).join("\n")];
      if (note.recording_created_at) {
        const date = activityDateTime.format(new Date(note.recording_created_at));
        const practice = text(note.recording_practice ?? "");
        details.push("Gravação vinculada em " + date + (practice ? " (" + practice + ")" : "") + ".");
      }
      return [
        activityDateTime.format(new Date(note.created_at)),
        [text(note.author_name), text(note.author_category ?? "")].filter(Boolean).join("\n"),
        details.join("\n"),
      ];
    });
    const columns = [33, 45, usable - 78];
    tableTitle("Observações profissionais", rows[0], columns);
    autoTable(doc, {
      ...tableSettings,
      startY: y,
      head: [["Data e hora", "Profissional", "Observação"]],
      columnStyles: { 0: { cellWidth: columns[0] }, 1: { cellWidth: columns[1] }, 2: { cellWidth: columns[2] } },
      body: rows,
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  } else {
    tableTitle("Observações profissionais");
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    doc.text("Nenhuma observação disponível no período selecionado.", margin, y + 2);
    y += 13;
  }

  if (!brief) {
    const ordered = [...events].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id));
    const rows = ordered.map((event) => [
      activityDateTime.format(new Date(event.created_at)),
      eventTypeLabel(event) + (event.symbol_source === "custom" ? "\nPersonalizado" : ""),
      text(event.rotulo) || "-",
      text(event.categoria ?? "") || "-",
    ]);
    const columns = [32, 37, 68, usable - 137];
    tableTitle("Registros individuais", rows[0], columns);
    autoTable(doc, {
      ...tableSettings,
      startY: y,
      head: [["Data e hora", "Tipo", "Símbolo ou mensagem", "Categoria"]],
      columnStyles: { 0: { cellWidth: columns[0] }, 1: { cellWidth: columns[1] }, 2: { cellWidth: columns[2] }, 3: { cellWidth: columns[3] } },
      body: rows.length ? rows : [[{
        content: "Nenhum registro de comunicação no período selecionado.",
        colSpan: 4,
        styles: { halign: "center", minCellHeight: 12, valign: "middle" },
      }]],
    });
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    if (page > 1) {
      header();
      doc.setFontSize(8);
      doc.setTextColor(...ink);
      doc.text(patientName, margin, 40, { maxWidth: usable });
      doc.setFontSize(7.5);
      doc.setTextColor(...muted);
      doc.text("Período: " + periodLabel, margin, 48);
    }
    doc.setDrawColor(...rule);
    doc.line(margin, bottom + 3, width - margin, bottom + 3);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...muted);
    doc.text(CLINICAL_FOOTER, margin, bottom + 8, { maxWidth: usable - 28 });
    doc.text("Página " + page + " de " + pages, width - margin, bottom + 8, { align: "right" });
  }
  return doc;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Exportação cancelada.", "AbortError");
}

export async function downloadPatientReport(
  input: PatientReportInput,
  options: { signal?: AbortSignal; beforeSave?: () => Promise<void> } = {},
): Promise<void> {
  throwIfAborted(options.signal);
  const doc = await buildPatientReport(input);
  throwIfAborted(options.signal);
  await options.beforeSave?.();
  throwIfAborted(options.signal);
  doc.save(patientReportFileName(input.period, input.model));
}
