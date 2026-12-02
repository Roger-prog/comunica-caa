import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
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
import type { PatientReportInput, ReportModel } from "../lib/patientReport";
import {
  assertProfessionalPatientAccess,
  fetchPatientEvents,
  fetchProfessionalActivitySummary,
  fetchReportProfessional,
  listProfessionalPatients,
  ProfessionalError,
  redeemInvitation,
} from "../lib/professional";

export { todayInSaoPaulo, validateReportPeriod, type ReportPeriod };

const demoPatients: Crianca[] = [
  {
    id: "professional-demo-ana",
    usuario_id: "demo-guardian",
    nome: "Ana (demonstração)",
    created_at: "2026-01-01T12:00:00Z",
    updated_at: "2026-01-01T12:00:00Z",
  },
  {
    id: "professional-demo-bruno",
    usuario_id: "demo-guardian",
    nome: "Bruno (demonstração)",
    created_at: "2026-01-01T12:00:00Z",
    updated_at: "2026-01-01T12:00:00Z",
  },
];

export function demoProfessionalEvents(patientId: string, period: ReportPeriod): Comunicacao[] {
  const day = todayInSaoPaulo();
  if (day < period.from || day > period.to) return [];
  return [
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
  ];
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
  const [patientsState, setPatientsState] = useState<{
    owner: string;
    rows: Crianca[];
    loading: boolean;
    error: string | null;
  }>({ owner, rows: [], loading: true, error: null });
  const [summaryState, setSummaryState] = useState<{
    key: string;
    summary?: ActivitySummary;
    error?: string;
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
  ]);
  const currentContext = useRef(contextKey);
  currentContext.current = contextKey;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setPatientsState({ owner, rows: [], loading: true, error: null });
    if (!preview && !userId) {
      setPatientsState({
        owner,
        rows: [],
        loading: false,
        error: "Entre na sua conta para acessar os pacientes vinculados.",
      });
      return () => {
        active = false;
        controller.abort();
      };
    }
    void (
      preview
        ? Promise.resolve(demoPatients)
        : listProfessionalPatients(controller.signal)
    )
      .then((rows) => {
        if (!active || currentOwner.current !== owner) return;
        setPatientsState({ owner, rows, loading: false, error: null });
        setSelectedId((current) =>
          rows.some((patient) => patient.id === current)
            ? current
            : (rows[0]?.id ?? ""),
        );
      })
      .catch((error: unknown) => {
        if (active && currentOwner.current === owner)
          setPatientsState({
            owner,
            rows: [],
            loading: false,
            error: sanitized(error, unavailable),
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
    void (
      preview
        ? Promise.resolve(summarizeActivity(demoProfessionalEvents(patientId, period)))
        : fetchProfessionalActivitySummary(patientId, period, controller.signal)
    )
      .then((summary) => {
        if (active && currentContext.current === contextKey)
          setSummaryState({ key: contextKey, summary });
      })
      .catch((error: unknown) => {
        if (active && currentContext.current === contextKey)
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
    summary: summaryCurrent?.summary,
    summaryLoading: Boolean(selectedPatient && !periodError && !summaryCurrent),
    summaryError: summaryCurrent?.error,
    redeem,
    redeeming: redeemState.owner === owner && redeemState.pending,
    redeemError: redeemState.owner === owner ? redeemState.error : null,
    redeemSuccess: redeemState.owner === owner ? redeemState.success : null,
    reload,
    reportData,
    verifyReportAccess,
  };
}
