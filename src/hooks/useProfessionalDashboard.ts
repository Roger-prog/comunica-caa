import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Pictogram } from "../data/pictograms";
import {
  activityInPeriod,
  recentActivityPeriod,
  summarizeActivity,
  todayInSaoPaulo,
  validateActivityPeriod as validateReportPeriod,
  type ActivityPeriod as ReportPeriod,
  type ActivitySummary,
} from "../lib/activityEvents";
import { formatBrazilianDay, parseBrazilianDay } from "../lib/brazilianDates";
import type { Comunicacao, Crianca } from "../lib/database.types";
import { fetchReportObservations, verifyReportObservations } from "../lib/patientObservations";
import { DEFAULT_BOARD_SETTINGS, normalizeBoardSettings, type CatalogOverride, type CustomSymbol } from "../lib/patientBoardModel";
import type { PatientReportInput, ReportModel } from "../lib/patientReport";
import {
  assertProfessionalPatientAccess,
  createProfessionalPatient,
  deleteProfessionalPatient,
  duplicateProfessionalBoard,
  fetchPatientEvents,
  fetchProfessionalActivitySummary,
  fetchReportProfessional,
  listProfessionalPatients,
  ProfessionalError,
  recordProfessionalActivity,
  redeemInvitation,
} from "../lib/professional";
import { clearProfessionalCache, readProfessionalCache, writeProfessionalCache } from "../offline/professionalCache";

export { todayInSaoPaulo, validateReportPeriod, type ReportPeriod };

const DEMO_PRO_PATIENTS_KEY = "digo.demo.pro.patients.v1";
const DEMO_PRO_EVENTS_KEY = "digo.demo.pro.events.v1";

const demoPatients: Crianca[] = [
  {
    id: "professional-demo-ana",
    usuario_id: "demo-guardian",
    nome: "Ana (demonstração)",
    created_at: "2026-01-01T12:00:00Z",
    updated_at: "2026-01-01T12:00:00Z",
    board_access: true,
  },
  {
    id: "professional-demo-bruno",
    usuario_id: "demo-guardian",
    nome: "Bruno (demonstração)",
    created_at: "2026-01-01T12:00:00Z",
    updated_at: "2026-01-01T12:00:00Z",
    board_access: true,
  },
];

function readDemoPatients(): Crianca[] {
  try {
    const raw = localStorage.getItem(DEMO_PRO_PATIENTS_KEY);
    if (!raw) return demoPatients;
    const parsed = JSON.parse(raw) as Crianca[];
    if (!Array.isArray(parsed) || !parsed.length) return demoPatients;
    return parsed.map((patient) => ({ ...patient, board_access: true }));
  } catch {
    return demoPatients;
  }
}

function readDemoEventsMap(): Record<string, Comunicacao[]> {
  try {
    const raw = localStorage.getItem(DEMO_PRO_EVENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Comunicacao[]>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function demoProfessionalEvents(patientId: string, period: ReportPeriod): Comunicacao[] {
  const day = todayInSaoPaulo();
  const base: Comunicacao[] = day >= period.from && day <= period.to && (
    patientId === "professional-demo-ana" || patientId === "professional-demo-bruno"
  ) ? [
    {
      id: `${patientId}-water`,
      usuario_id: "demo-guardian",
      crianca_id: patientId,
      pictograma_id: "agua",
      rotulo: "Água",
      categoria: "Necessidades",
      event_type: "symbol_selection",
      symbol_source: "catalog",
      arasaac_id: null,
      created_at: `${day}T14:30:00-03:00`,
    },
    {
      id: `${patientId}-more`,
      usuario_id: "demo-guardian",
      crianca_id: patientId,
      pictograma_id: "mais",
      rotulo: "Mais",
      categoria: "Conversar",
      event_type: "symbol_selection",
      symbol_source: "catalog",
      arasaac_id: null,
      created_at: `${day}T10:15:00-03:00`,
    },
  ] : [];
  const stored = readDemoEventsMap()[patientId] ?? [];
  return [...activityInPeriod(stored, period), ...base];
}

function appendDemoEvent(patientId: string, event: Comunicacao) {
  const map = readDemoEventsMap();
  const next = { ...map, [patientId]: [event, ...(map[patientId] ?? [])] };
  try {
    localStorage.setItem(DEMO_PRO_EVENTS_KEY, JSON.stringify(next));
  } catch { /* ignore quota failures in demo */ }
}

function cloneDemoBoard(sourceId: string, targetId: string) {
  const targetBoard = localStorage.getItem(`digo-demo-board-${targetId}`);
  const targetSymbols = localStorage.getItem(`digo-demo-custom-symbols-${targetId}`);
  const targetOverrides = localStorage.getItem(`digo-demo-catalog-overrides-${targetId}`);
  if (targetBoard || (targetSymbols && targetSymbols !== "[]") || (targetOverrides && targetOverrides !== "[]")) {
    throw new ProfessionalError("A prancha de destino precisa estar vazia para receber uma cópia.");
  }
  const sourceSymbolsRaw = localStorage.getItem(`digo-demo-custom-symbols-${sourceId}`);
  const sourceSymbols = sourceSymbolsRaw ? (JSON.parse(sourceSymbolsRaw) as CustomSymbol[]) : [];
  const idMap = new Map<string, string>();
  const clonedSymbols: CustomSymbol[] = [];
  for (const sym of sourceSymbols) {
    if (sym.image_path) continue;
    const newId = crypto.randomUUID();
    idMap.set(sym.id, newId);
    clonedSymbols.push({ ...sym, id: newId, crianca_id: targetId, version: 1 });
  }
  const mapId = (id: string) => idMap.get(id) ?? id;
  const sourceBoardRaw = localStorage.getItem(`digo-demo-board-${sourceId}`);
  const sourceSettings = sourceBoardRaw
    ? normalizeBoardSettings(JSON.parse(sourceBoardRaw))
    : DEFAULT_BOARD_SETTINGS;
  const clonedSettings = {
    ...sourceSettings,
    historyRecording: true,
    favorites: sourceSettings.favorites.map(mapId),
    hidden: sourceSettings.hidden.map(mapId),
    activities: sourceSettings.activities.map(mapId),
    homeSymbols: sourceSettings.homeSymbols ? sourceSettings.homeSymbols.map(mapId) : null,
    labels: Object.fromEntries(Object.entries(sourceSettings.labels).map(([k, v]) => [mapId(k), v])),
    speech: Object.fromEntries(Object.entries(sourceSettings.speech).map(([k, v]) => [mapId(k), v])),
    colors: Object.fromEntries(Object.entries(sourceSettings.colors).map(([k, v]) => [mapId(k), v])),
    symbolOrder: Object.fromEntries(Object.entries(sourceSettings.symbolOrder).map(([k, v]) => [k, v.map(mapId)])),
    layouts: Object.fromEntries(Object.entries(sourceSettings.layouts).map(([k, v]) => [k, v ? v.map(mapId) : null])),
  };
  localStorage.setItem(`digo-demo-board-${targetId}`, JSON.stringify(clonedSettings));
  if (clonedSymbols.length) {
    localStorage.setItem(`digo-demo-custom-symbols-${targetId}`, JSON.stringify(clonedSymbols));
  }
  const sourceOverridesRaw = localStorage.getItem(`digo-demo-catalog-overrides-${sourceId}`);
  if (sourceOverridesRaw) {
    const overrides = (JSON.parse(sourceOverridesRaw) as CatalogOverride[]).map((item) => ({
      ...item,
      crianca_id: targetId,
    }));
    localStorage.setItem(`digo-demo-catalog-overrides-${targetId}`, JSON.stringify(overrides));
  }
}

const unavailable =
  "Não foi possível acessar os pacientes. Verifique sua conexão e tente novamente.";
const eventFailure =
  "Não foi possível carregar as comunicações do período. Tente novamente.";
const sanitized = (error: unknown, fallback: string) =>
  error instanceof ProfessionalError ? error.message : fallback;

export function useProfessionalDashboard(
  userId: string | null,
  preview: boolean,
) {
  const owner = preview ? "preview" : `user:${userId ?? "none"}`;
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  const [dates, setDates] = useState<ReportPeriod>(() => {
    const { from, to } = recentActivityPeriod(30);
    return { from: formatBrazilianDay(from), to: formatBrazilianDay(to) };
  });
  const period = useMemo(() => ({ from: parseBrazilianDay(dates.from), to: parseBrazilianDay(dates.to) }), [dates]);
  const [selectedId, setSelectedId] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  // New activity refreshes the indicators only; reloading the patients would close the open board.
  const [activityVersion, setActivityVersion] = useState(0);
  const [patientsState, setPatientsState] = useState<{
    owner: string;
    rows: Crianca[];
    loading: boolean;
    error: string | null;
    offline: boolean;
  }>({ owner, rows: [], loading: true, error: null, offline: false });
  const [summaryState, setSummaryState] = useState<{
    key: string;
    summary?: ActivitySummary;
    error?: string;
    offline?: boolean;
  }>();
  const [redeemState, setRedeemState] = useState<{
    owner: string;
    pending: boolean;
    error: string | null;
    success: string | null;
  }>({ owner, pending: false, error: null, success: null });
  const redeemFlight = useRef<symbol | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const patients = patientsState.owner === owner ? patientsState.rows : [];
  const selectedPatient = useMemo(
    () => patients.find((patient) => patient.id === selectedId) ?? null,
    [patients, selectedId],
  );
  const invalidDate = (!period.from && Boolean(dates.from.trim())) || (!period.to && Boolean(dates.to.trim()));
  const periodError = invalidDate ? "Informe datas válidas no formato DD/MM/AAAA." : validateReportPeriod(period);
  const contextKey = JSON.stringify([
    owner,
    selectedPatient?.id ?? "",
    period.from,
    period.to,
    reloadVersion,
    activityVersion,
  ]);
  const currentContext = useRef(contextKey);
  currentContext.current = contextKey;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setPatientsState({ owner, rows: [], loading: true, error: null, offline: false });
    if (!preview && !userId) {
      clearProfessionalCache();
      setPatientsState({
        owner,
        rows: [],
        loading: false,
        error: "Entre na sua conta para acessar os pacientes vinculados.",
        offline: false,
      });
      return () => {
        active = false;
        controller.abort();
      };
    }
    void (
      preview
        ? Promise.resolve(readDemoPatients())
        : listProfessionalPatients(controller.signal)
    )
      .then((rows) => {
        if (!active || currentOwner.current !== owner) return;
        if (!preview && userId) void writeProfessionalCache(userId, "patients", rows);
        setPatientsState({ owner, rows, loading: false, error: null, offline: false });
        setSelectedId((current) =>
          rows.some((patient) => patient.id === current)
            ? current
            : (rows[0]?.id ?? ""),
        );
      })
      .catch(async (error: unknown) => {
        if (!active || currentOwner.current !== owner) return;
        if (!preview && userId && typeof navigator !== "undefined" && navigator.onLine === false) {
          const cached = await readProfessionalCache<Crianca[]>(userId, "patients");
          if (active && currentOwner.current === owner && cached?.length) {
            setPatientsState({ owner, rows: cached, loading: false, error: null, offline: true });
            setSelectedId((current) =>
              cached.some((patient) => patient.id === current) ? current : (cached[0]?.id ?? ""),
            );
            return;
          }
        }
        setPatientsState({
          owner,
          rows: [],
          loading: false,
          error: sanitized(error, unavailable),
          offline: false,
        });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [owner, preview, userId, reloadVersion]);

  useEffect(() => {
    if (!selectedPatient || periodError) return;
    const controller = new AbortController();
    let active = true;
    const patientId = selectedPatient.id;
    const cacheKey = `summary:${patientId}:${period.from}:${period.to}`;
    void (
      preview
        ? Promise.resolve(summarizeActivity(demoProfessionalEvents(patientId, period)))
        : fetchProfessionalActivitySummary(patientId, period, controller.signal)
    )
      .then((summary) => {
        if (!active || currentContext.current !== contextKey) return;
        if (!preview && userId) void writeProfessionalCache(userId, cacheKey, summary);
        setSummaryState({ key: contextKey, summary, offline: false });
      })
      .catch(async (error: unknown) => {
        if (!active || currentContext.current !== contextKey) return;
        if (!preview && userId && typeof navigator !== "undefined" && navigator.onLine === false) {
          const cached = await readProfessionalCache<ActivitySummary>(userId, cacheKey);
          if (active && currentContext.current === contextKey && cached) {
            setSummaryState({ key: contextKey, summary: cached, offline: true });
            return;
          }
        }
        setSummaryState({
          key: contextKey,
          error: sanitized(error, eventFailure),
        });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    contextKey,
    selectedPatient?.id,
    period.from,
    period.to,
    periodError,
    preview,
    reloadVersion,
    userId,
  ]);

  const redeem = useCallback(
    async (code: string): Promise<boolean> => {
      if (redeemFlight.current) return false;
      if (preview || !userId) {
        setRedeemState({
          owner,
          pending: false,
          error: "Entre na sua conta para vincular um paciente.",
          success: null,
        });
        return false;
      }
      if (!/^\d{6}$/.test(code)) {
        setRedeemState({
          owner,
          pending: false,
          error: "Informe o código com seis dígitos numéricos.",
          success: null,
        });
        return false;
      }
      const token = Symbol();
      redeemFlight.current = token;
      setRedeemState({ owner, pending: true, error: null, success: null });
      try {
        const outcome = await redeemInvitation(code);
        if (!mounted.current || currentOwner.current !== owner) return false;
        setRedeemState({
          owner,
          pending: false,
          error: null,
          success: outcome === "pending"
            ? "Pedido enviado. O responsável precisa autorizar o acesso."
            : "Paciente vinculado. A lista foi atualizada.",
        });
        setReloadVersion((version) => version + 1);
        return true;
      } catch (error) {
        if (mounted.current && currentOwner.current === owner)
          setRedeemState({
            owner,
            pending: false,
            error: sanitized(
              error,
              "Não foi possível resgatar o convite. Tente novamente.",
            ),
            success: null,
          });
        return false;
      } finally {
        if (redeemFlight.current === token) redeemFlight.current = null;
      }
    },
    [owner, preview, userId],
  );

  const createPatient = useCallback(async (name: string): Promise<Crianca> => {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 80) {
      throw new ProfessionalError("Informe um nome com até 80 caracteres.");
    }
    let created: Crianca;
    if (preview) {
      const now = new Date().toISOString();
      created = {
        id: `professional-demo-${crypto.randomUUID()}`,
        usuario_id: "demo-profissional",
        nome: trimmed,
        created_at: now,
        updated_at: now,
        board_access: true,
      };
      const next = [...readDemoPatients(), created].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      try {
        localStorage.setItem(DEMO_PRO_PATIENTS_KEY, JSON.stringify(next));
      } catch { /* ignore storage restrictions */ }
      setPatientsState((state) => ({ ...state, rows: next }));
      setSelectedId(created.id);
      return created;
    }
    if (!userId) throw new ProfessionalError("Entre na sua conta para criar um paciente.");
    created = await createProfessionalPatient(trimmed);
    setSelectedId(created.id);
    setReloadVersion((version) => version + 1);
    return created;
  }, [preview, userId]);

  const deletePatient = useCallback(async (patient: Crianca) => {
    if (preview) {
      const next = readDemoPatients().filter((item) => item.id !== patient.id);
      try {
        localStorage.setItem(DEMO_PRO_PATIENTS_KEY, JSON.stringify(next));
      } catch { /* ignore storage restrictions */ }
    } else {
      if (!userId) throw new ProfessionalError("Entre na sua conta para excluir pacientes.");
      await deleteProfessionalPatient(patient.id, patient.nome);
    }
    setReloadVersion((version) => version + 1);
  }, [preview, userId]);

  const duplicateBoard = useCallback(async (sourceId: string, targetId: string, expectedVersion: number) => {
    if (preview) {
      cloneDemoBoard(sourceId, targetId);
      setReloadVersion((version) => version + 1);
      return;
    }
    if (!userId) throw new ProfessionalError("Entre na sua conta para duplicar pranchas.");
    await duplicateProfessionalBoard(sourceId, targetId, expectedVersion);
    setReloadVersion((version) => version + 1);
  }, [preview, userId]);

  const recordBoardSelection = useCallback(async (patientId: string, pictogram: Pictogram, sessionId: string) => {
    const details = {
      event_type: "symbol_selection" as const,
      symbol_source: (pictogram.source === "custom" ? "custom" : "catalog") as "custom" | "catalog",
      arasaac_id: pictogram.imagePath ? null : (pictogram.arasaacId ?? null),
      pictograma_id: pictogram.id,
      rotulo: pictogram.label,
      categoria: pictogram.category,
      session_id: sessionId,
    };
    if (preview) {
      appendDemoEvent(patientId, {
        ...details,
        id: crypto.randomUUID(),
        usuario_id: "demo-profissional",
        crianca_id: patientId,
        created_at: new Date().toISOString(),
      });
      setActivityVersion((version) => version + 1);
      return;
    }
    await recordProfessionalActivity(patientId, details);
    setActivityVersion((version) => version + 1);
  }, [preview]);

  const recordBoardPlayback = useCallback(async (patientId: string, message: string, sessionId: string) => {
    const details = {
      event_type: "message_playback" as const,
      symbol_source: null,
      arasaac_id: null,
      pictograma_id: null,
      rotulo: message,
      categoria: null,
      session_id: sessionId,
    };
    if (preview) {
      appendDemoEvent(patientId, {
        ...details,
        id: crypto.randomUUID(),
        usuario_id: "demo-profissional",
        crianca_id: patientId,
        created_at: new Date().toISOString(),
      });
      setActivityVersion((version) => version + 1);
      return;
    }
    await recordProfessionalActivity(patientId, details);
    setActivityVersion((version) => version + 1);
  }, [preview]);

  const reportData = useCallback(
    async (model: ReportModel, signal: AbortSignal): Promise<PatientReportInput> => {
      if (!selectedPatient || periodError || (!preview && !userId))
        throw new Error("report_unavailable");
      const expectedContext = contextKey;
      const snapshot = {
        patient: { id: selectedPatient.id, nome: selectedPatient.nome },
        period: { ...period },
      };
      const id = selectedPatient.id;
      const data = model === "summary"
        ? preview ? Promise.resolve(summarizeActivity(demoProfessionalEvents(id, period))) : fetchProfessionalActivitySummary(id, period, signal)
        : preview ? Promise.resolve(demoProfessionalEvents(id, period)) : fetchPatientEvents(id, period, signal);
      const [records, professional, observations] = await Promise.all([
        data,
        preview ? null : fetchReportProfessional(id, signal),
        preview ? [] : fetchReportObservations(id, period, signal),
      ]);
      if (
        signal.aborted ||
        !mounted.current ||
        currentContext.current !== expectedContext
      )
        throw new DOMException("Exportação cancelada.", "AbortError");
      const metadata = { ...snapshot, professional, observations };
      return Array.isArray(records) ? { ...metadata, model: "detailed", events: records } : { ...metadata, model: "summary", summary: records };
    },
    [
      contextKey,
      selectedPatient,
      period.from,
      period.to,
      periodError,
      preview,
      userId,
    ],
  );

  async function verifyReportAccess(report: PatientReportInput, signal: AbortSignal) {
    if (preview) return;
    await assertProfessionalPatientAccess(report.patient.id, signal);
    await verifyReportObservations(report.patient.id, report.observations ?? [], signal);
  }

  const summaryCurrent = summaryState?.key === contextKey ? summaryState : undefined;
  const reload = useCallback(
    () => setReloadVersion((version) => version + 1),
    [],
  );
  return {
    patients,
    selectedPatient,
    selectedId,
    setSelectedId,
    period,
    dates,
    setDates,
    periodError,
    contextKey,
    loading: patientsState.owner !== owner || patientsState.loading,
    error: patientsState.owner === owner ? patientsState.error : null,
    offlineSnapshot: patientsState.owner === owner && patientsState.offline,
    summary: summaryCurrent?.summary,
    summaryLoading: Boolean(selectedPatient && !periodError && !summaryCurrent),
    summaryError: summaryCurrent?.error,
    redeem,
    redeeming: redeemState.owner === owner && redeemState.pending,
    redeemError: redeemState.owner === owner ? redeemState.error : null,
    redeemSuccess: redeemState.owner === owner ? redeemState.success : null,
    createPatient,
    deletePatient,
    duplicateBoard,
    recordBoardSelection,
    recordBoardPlayback,
    reload,
    reportData,
    verifyReportAccess,
  };
}
