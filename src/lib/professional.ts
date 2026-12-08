import { supabase } from "./supabase";
import { fetchActivitySummary, fetchHistoryPage } from "./history";
import type { ActivityFilter, ActivityPeriod } from "./activityEvents";
import type {
  CaaInvitation,
  CommunicationEventType,
  CommunicationSymbolSource,
  Comunicacao,
  Crianca,
  ProfessionalMember,
} from "./database.types";

export class ProfessionalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfessionalError";
  }
}
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_EVENTS = 10_000;
const PAGE_SIZE = 500;
const numericCode = (code: string) =>
  code.length === 6 && /^[0-9]+$/.test(code);
const FIELDS =
  "id,usuario_id,crianca_id,pictograma_id,rotulo,categoria,created_at,event_type,symbol_source,arasaac_id";
const generic = () =>
  new ProfessionalError(
    "Não foi possível acessar os dados. Verifique sua conexão e tente novamente.",
  );
function client() {
  if (!supabase)
    throw new ProfessionalError(
      "Entre em uma conta conectada para utilizar este recurso.",
    );
  return supabase;
}
function patientId(value: string) {
  if (!UUID.test(value))
    throw new ProfessionalError("Selecione um perfil válido.");
}
function aborted(signal?: AbortSignal) {
  if (signal?.aborted)
    throw new DOMException("Operação cancelada", "AbortError");
}
async function userId() {
  const { data, error } = await client().auth.getUser();
  if (error || !data.user)
    throw new ProfessionalError("Sua sessão expirou. Entre novamente.");
  return data.user.id;
}

export function validateReportPeriod(period: { from: string; to: string }) {
  const valid = (day: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day &&
    day >= "2020-01-01";
  if (!valid(period.from) || !valid(period.to) || period.from > period.to)
    throw new ProfessionalError("Informe um período válido a partir de 2020.");
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  if (period.to > today)
    throw new ProfessionalError("Selecione um período até a data atual.");
  const days =
    (Date.parse(period.to) - Date.parse(period.from)) / 86_400_000 + 1;
  if (days > 366)
    throw new ProfessionalError("Selecione um período de até 366 dias.");
  const next = new Date(Date.parse(period.to) + 86_400_000)
    .toISOString()
    .slice(0, 10);
  return {
    start: `${period.from}T00:00:00-03:00`,
    end: `${next}T00:00:00-03:00`,
  };
}

export function invitationMailto(code: string, expiresAt: string): string {
  if (!numericCode(code) || !Number.isFinite(Date.parse(expiresAt)))
    throw new ProfessionalError("O convite não está disponível.");
  const expiration = new Date(expiresAt).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });
  const subject = "Convite para acompanhamento no Digo";
  // Do not put patient names, medical information or account identifiers in email.
  const body = `Olá!\n\nConvido você a acompanhar um perfil no Digo.\n\nCódigo de vínculo: ${code}\nVálido até ${expiration} (horário de Brasília).\n\nEntre no Digo, abra Profissional e informe o código de seis dígitos. O convite permite consultar o histórico e gerar relatórios, e pode ser utilizado uma única vez.\n`;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export async function createInvitation(id: string): Promise<CaaInvitation> {
  patientId(id);
  const { data, error } = await client()
    .rpc("create_caa_invitation", { p_crianca_id: id })
    .single();
  if (error || !data || !numericCode(data.code)) throw generic();
  return data;
}

export async function listGuardianMembers(
  id: string,
  signal?: AbortSignal,
): Promise<ProfessionalMember[]> {
  patientId(id);
  aborted(signal);
  let query = client().rpc("list_caa_members", { p_crianca_id: id });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  aborted(signal);
  if (error) throw generic();
  if (!data?.length) return [];

  let permissions = client().from("caa_members")
    .select("professional_id,board_access").eq("crianca_id", id);
  if (signal) permissions = permissions.abortSignal(signal);
  const access = await permissions;
  aborted(signal);
  if (access.error) throw generic();
  const byProfessional = new Map(
    access.data.map((row) => [row.professional_id, row.board_access]),
  );
  return data.filter((member) => byProfessional.has(member.professional_id))
    .map((member) => ({ ...member, board_access: byProfessional.get(member.professional_id) === true }));
}

export async function setBoardMemberAccess(
  id: string, professionalId: string, allowed: boolean,
): Promise<void> {
  patientId(id);
  patientId(professionalId);
  const { data, error } = await client().rpc("set_caa_board_member_access", {
    p_crianca_id: id,
    p_professional_id: professionalId,
    p_allowed: allowed,
  });
  if (error || data !== allowed) throw generic();
}

export async function revokeMember(
  id: string,
  professionalId: string,
): Promise<void> {
  patientId(id);
  patientId(professionalId);
  const { error } = await client().rpc("revoke_caa_member", {
    p_crianca_id: id,
    p_professional_id: professionalId,
  });
  if (error) throw generic();
}

export async function approveProfessionalMember(id: string, professionalId: string): Promise<void> {
  patientId(id);
  patientId(professionalId);
  const { data, error } = await client().rpc("approve_caa_professional_member", {
    p_crianca_id: id, p_professional_id: professionalId,
  });
  if (error || !data) throw generic();
}

export async function redeemInvitation(code: string): Promise<"pending" | void> {
  if (!numericCode(code))
    throw new ProfessionalError("Informe os seis dígitos do convite.");
  const { data, error } = await client()
    .rpc("redeem_caa_invitation", { p_code: code })
    .single();
  if (error || !data) throw generic();
  if (data.status === "rate_limited") {
    const minutes = Math.max(1, Math.ceil(data.retry_after_seconds / 60));
    throw new ProfessionalError(
      `Limite de tentativas atingido. Aguarde ${minutes} minuto(s) antes de tentar novamente.`,
    );
  }
  if (data.status === "pending") return "pending";
  if (!["linked", "already_linked"].includes(data.status))
    throw new ProfessionalError("Código inválido, expirado ou já utilizado.");
}

export async function listProfessionalPatients(
  signal?: AbortSignal,
): Promise<Crianca[]> {
  aborted(signal);
  const id = await userId();
  aborted(signal);
  const permissions = new Map<string, boolean>();
  let lastId: string | undefined;
  for (;;) {
    let query = client()
      .from("caa_members")
      .select("crianca_id,board_access")
      .eq("professional_id", id)
      .order("crianca_id")
      .limit(PAGE_SIZE);
    if (lastId) query = query.gt("crianca_id", lastId);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    aborted(signal);
    if (error) throw generic();
    const rows = data ?? [];
    if (!rows.length) break;
    for (const member of rows) {
      if (!UUID.test(member.crianca_id)) throw generic();
      permissions.set(member.crianca_id, member.board_access === true);
    }
    const next = rows.at(-1)!.crianca_id;
    if (lastId && next <= lastId) throw generic();
    lastId = next;
  }
  const ids = Array.from(permissions.keys());
  if (!ids.length) return [];
  // Membership RLS is still enforced when selecting the children by these IDs.
  const children: Crianca[] = [];
  for (let offset = 0; offset < ids.length; offset += PAGE_SIZE) {
    const requested = ids.slice(offset, offset + PAGE_SIZE);
    let childCursor: string | undefined;
    for (;;) {
      let batch = client()
        .from("criancas")
        .select("*")
        .in("id", requested)
        .order("id")
        .limit(PAGE_SIZE);
      if (childCursor) batch = batch.gt("id", childCursor);
      if (signal) batch = batch.abortSignal(signal);
      const response = await batch;
      aborted(signal);
      if (response.error) throw generic();
      if (!response.data.length) break;
      if (response.data.some((child) => !requested.includes(child.id)))
        throw generic();
      children.push(...response.data.map((child) => ({ ...child, board_access: permissions.get(child.id) === true })));
      const next = response.data.at(-1)!.id;
      if (childCursor && next <= childCursor) throw generic();
      childCursor = next;
    }
  }
  return children.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

// PostgREST preserves PostgreSQL microseconds, while Date.parse truncates them.
function eventTimestamp(value: string) {
  const fraction = value.match(/\.(\d{1,6})(?:Z|[+-]\d{2}:\d{2})$/i)?.[1] ?? "";
  return Date.parse(value) * 1000 + Number(fraction.padEnd(6, "0").slice(3));
}

type EventPeriod = { from: string; to: string };

async function requirePatientAccess(
  id: string, readerId: string, scope: "guardian" | "professional", signal?: AbortSignal,
) {
  let query = scope === "guardian"
    ? client().from("criancas").select("id").eq("id", id).eq("usuario_id", readerId)
    : client().from("caa_members").select("id").eq("crianca_id", id).eq("professional_id", readerId);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  aborted(signal);
  if (error) throw generic();
  if (!data) throw new ProfessionalError(scope === "guardian"
    ? "O paciente selecionado não está disponível. Atualize a lista de pacientes."
    : "O vínculo com este paciente não está disponível. Atualize a lista de pacientes.");
}

export async function assertProfessionalPatientAccess(id: string, signal?: AbortSignal) {
  aborted(signal);
  patientId(id);
  const readerId = await userId();
  aborted(signal);
  await requirePatientAccess(id, readerId, "professional", signal);
  return readerId;
}

export async function fetchProfessionalActivitySummary(id: string, period: ActivityPeriod, signal: AbortSignal) {
  const readerId = await assertProfessionalPatientAccess(id, signal);
  const summary = await fetchActivitySummary(id, period, signal);
  await requirePatientAccess(id, readerId, "professional", signal);
  return summary;
}

export async function fetchProfessionalHistoryPage(
  id: string, period: ActivityPeriod, filter: ActivityFilter, search: string, cursor: Comunicacao | undefined, signal: AbortSignal,
) {
  const readerId = await assertProfessionalPatientAccess(id, signal);
  const page = await fetchHistoryPage(id, period, filter, search, cursor, signal);
  await requirePatientAccess(id, readerId, "professional", signal);
  return page;
}

export async function fetchReportProfessional(id: string, signal: AbortSignal) {
  const readerId = await assertProfessionalPatientAccess(id, signal);
  const { data, error } = await client().from("caa_profiles").select("nome,professional_category")
    .eq("id", readerId).abortSignal(signal).maybeSingle();
  aborted(signal);
  if (error) throw generic();
  return data ? { name: data.nome, category: data.professional_category ?? null } : null;
}

export function fetchPatientEvents(
  id: string,
  period: EventPeriod,
  signal?: AbortSignal,
): Promise<Comunicacao[]> {
  return fetchScopedEvents(id, period, "professional", signal);
}

export function fetchGuardianPatientEvents(
  id: string,
  period: EventPeriod,
  signal?: AbortSignal,
): Promise<Comunicacao[]> {
  return fetchScopedEvents(id, period, "guardian", signal);
}

async function fetchScopedEvents(
  id: string,
  period: EventPeriod,
  scope: "guardian" | "professional",
  signal?: AbortSignal,
): Promise<Comunicacao[]> {
  aborted(signal);
  patientId(id);
  const { start, end } = validateReportPeriod(period);
  const readerId = await userId();
  aborted(signal);
  await requirePatientAccess(id, readerId, scope, signal);
  const events: Comunicacao[] = [];
  const seen = new Set<string>();
  let cursor: Comunicacao | undefined;
  // Keyset pagination keeps a stable upper boundary without the workspace's
  // 500-event display limit; every page is constrained again by database RLS.
  const snapshotEnd = new Date().toISOString();
  for (;;) {
    let query = client()
      .from("caa_events")
      .select(FIELDS)
      .eq("crianca_id", id)
      .gte("created_at", start)
      .lt("created_at", end)
      .lte("created_at", snapshotEnd)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(PAGE_SIZE);
    if (scope === "guardian") query = query.eq("usuario_id", readerId);
    if (cursor)
      query = query.or(
        `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
      );
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    aborted(signal);
    if (error) throw generic();
    const rows = data ?? [];
    for (const row of rows) {
      if (
        row.crianca_id !== id ||
        (scope === "guardian" && row.usuario_id !== readerId) ||
        !UUID.test(row.id) ||
        !Number.isFinite(eventTimestamp(row.created_at))
      )
        throw generic();
      if (!seen.has(row.id)) {
        events.push(row);
        seen.add(row.id);
      }
    }
    if (events.length > MAX_EVENTS)
      throw new ProfessionalError(
        "O período contém mais de 10.000 registros. Reduza o período para consultar todos os dados.",
      );
    if (!rows.length) break;
    const last = rows.at(-1)!;
    if (cursor) {
      const timestampChange = eventTimestamp(last.created_at) - eventTimestamp(cursor.created_at);
      if (timestampChange > 0 || (timestampChange === 0 && last.id >= cursor.id))
        throw generic();
    }
    cursor = last;
  }
  await requirePatientAccess(id, readerId, scope, signal);
  return events;
}

export async function createProfessionalPatient(name: string): Promise<Crianca> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) {
    throw new ProfessionalError("Informe um nome com até 80 caracteres.");
  }
  const { data, error } = await client()
    .rpc("create_caa_professional_patient", { p_nome: trimmed })
    .single();
  if (error || !data) {
    throw error?.code === "42501"
      ? new ProfessionalError("Sua conta não tem permissão para criar pacientes.")
      : generic();
  }
  return { ...data, board_access: true };
}

export async function deleteProfessionalPatient(patientId: string, name: string): Promise<void> {
  const { error } = await client()
    .rpc("delete_caa_professional_patient", { p_crianca_id: patientId, p_expected_name: name });
  if (!error) return;
  if (error.code === "42501") throw new ProfessionalError("Somente quem criou o paciente pode excluí-lo.");
  if (error.code === "23503") throw new ProfessionalError("Este paciente tem outras pessoas vinculadas e não pode ser excluído.");
  if (error.code === "55000") throw new ProfessionalError("Exclua primeiro as fotos enviadas para a prancha deste paciente.");
  throw generic();
}

export async function duplicateProfessionalBoard(
  sourceId: string,
  targetId: string,
  expectedVersion: number,
): Promise<void> {
  patientId(sourceId);
  patientId(targetId);
  if (sourceId === targetId) {
    throw new ProfessionalError("Escolha um paciente de origem diferente.");
  }
  const { error } = await client().rpc("duplicate_caa_professional_board", {
    p_source_id: sourceId,
    p_target_id: targetId,
    p_expected_version: expectedVersion,
  });
  if (error) {
    if (error.code === "40001") {
      throw new ProfessionalError("A prancha de destino foi alterada. Atualize e tente novamente.");
    }
    if (error.code === "22023") {
      throw new ProfessionalError("A prancha de destino precisa estar vazia para receber uma cópia.");
    }
    if (error.code === "42501") {
      throw new ProfessionalError("O acesso à prancha de origem ou destino não está disponível.");
    }
    throw generic();
  }
}

export async function recordProfessionalActivity(
  id: string,
  details: {
    event_type: CommunicationEventType;
    pictograma_id: string | null;
    rotulo: string;
    categoria: string | null;
    symbol_source: CommunicationSymbolSource | null;
    arasaac_id: number | null;
    session_id: string;
  },
): Promise<Comunicacao> {
  patientId(id);
  const { data, error } = await client().rpc("record_caa_professional_activity", {
    p_crianca_id: id,
    p_event_type: details.event_type,
    p_pictograma_id: details.pictograma_id,
    p_rotulo: details.rotulo,
    p_categoria: details.categoria,
    p_symbol_source: details.symbol_source,
    p_arasaac_id: details.arasaac_id,
    p_session_id: details.session_id,
  });
  if (error || !data) {
    if (error?.message?.toLowerCase().includes("disabled")) {
      throw new ProfessionalError("O registro de histórico está pausado para este paciente.");
    }
    if (error?.code === "42501") {
      throw new ProfessionalError("O vínculo ou a autorização desta prancha foi alterado.");
    }
    throw generic();
  }
  return data;
}
