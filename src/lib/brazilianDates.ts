export const BRAZILIAN_DATE_PATTERN = "DD/MM/AAAA";

export function formatBrazilianDay(day: string) {
  return day.split("-").reverse().join("/");
}

export function normalizeBrazilianDateDraft(value: string) {
  return /^\d{8}$/.test(value) ? `${value.slice(0, 2)}/${value.slice(2, 4)}/${value.slice(4)}` : value;
}

export function parseBrazilianDay(value: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(normalizeBrazilianDateDraft(value.trim()));
  if (!match) return "";
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const timestamp = Date.parse(iso);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === iso ? iso : "";
}
