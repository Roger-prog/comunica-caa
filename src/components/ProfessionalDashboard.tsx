import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ClipboardList,
  Download,
  Link2,
  LoaderCircle,
  RefreshCw,
  Users,
} from "lucide-react";
import { useProfessionalDashboard } from "../hooks/useProfessionalDashboard";
import { applyPatientBoard } from "../lib/boardPresentation";
import { usePatientBoard } from "../lib/patientBoard";
import { PatientObservationError } from "../lib/patientObservations";
import { downloadPatientReport, type ReportModel } from "../lib/patientReport";
import { ProfessionalError } from "../lib/professional";
import { BrazilianDateFields } from "./BrazilianDateFields";
import { DailyActivityChart } from "./ActivityViews";
import { LinkedPatientBoardPanel } from "./PatientBoardPanel";
import { ProfessionalActivityHistory } from "./ProfessionalActivityHistory";
import { ProfessionalBoardTest } from "./ProfessionalBoardTest";
import { PronunciationRecordings } from "./PronunciationRecordings";

export function ProfessionalDashboard({
  userId,
  preview,
}: {
  userId: string | null;
  preview: boolean;
}) {
  const dashboard = useProfessionalDashboard(userId, preview);
  const [code, setCode] = useState("");
  const [view, setView] = useState<"summary" | "records">("summary");
  const [model, setModel] = useState<ReportModel>("summary");
  const [editingBoardId, setEditingBoardId] = useState<string | null>(null);
  const [testBoardId, setTestBoardId] = useState<string | null>(null);
  const [exportState, setExportState] = useState<{
    key: string;
    pending: boolean;
    error: string | null;
    success: boolean;
  }>({ key: "", pending: false, error: null, success: false });
  const exportFlight = useRef<{ key: string; controller: AbortController } | null>(null);
  const exportKey = JSON.stringify([dashboard.contextKey, model]);
  const currentContext = useRef(exportKey);
  currentContext.current = exportKey;
  const codeId = useId();
  const descriptionId = useId();
  const pendingExport = exportState.key === exportKey && exportState.pending;
  const exportError = exportState.key === exportKey ? exportState.error : null;
  const exportSuccess = exportState.key === exportKey && exportState.success;
  const authorizedBoardId = !preview && dashboard.selectedPatient?.board_access ? dashboard.selectedPatient.id : null;
  const editorOpen = authorizedBoardId !== null && editingBoardId === authorizedBoardId;
  const testOpen = authorizedBoardId !== null && testBoardId === authorizedBoardId;
  const showHistory = view === "records" && !dashboard.periodError;
  const boardState = usePatientBoard(authorizedBoardId, userId, editorOpen || testOpen || showHistory);
  const historyBoard = authorizedBoardId && showHistory && boardState.status === "ready" ? boardState.board : null;
  const historyCatalog = useMemo(() => historyBoard
    ? new Map(applyPatientBoard(historyBoard, true).map((item) => [item.id, item]))
    : undefined, [historyBoard]);

  useEffect(() => () => {
    if (exportFlight.current?.key === exportKey) {
      exportFlight.current.controller.abort();
      exportFlight.current = null;
    }
  }, [exportKey]);

  useEffect(() => {
    setEditingBoardId(null);
    setTestBoardId(null);
  }, [authorizedBoardId]);

  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await dashboard.redeem(code)) setCode("");
  }

  async function exportReport() {
    const key = exportKey;
    if (
      !dashboard.selectedPatient ||
      dashboard.summaryLoading ||
      dashboard.summaryError ||
      dashboard.periodError ||
      dashboard.loading ||
      exportFlight.current?.key === key
    )
      return;
    exportFlight.current?.controller.abort();
    const controller = new AbortController();
    exportFlight.current = { key, controller };
    setExportState({ key, pending: true, error: null, success: false });
    try {
      // Recheck access and reload the full period immediately before export.
      const report = await dashboard.reportData(model, controller.signal);
      if (controller.signal.aborted || currentContext.current !== key) return;
      await downloadPatientReport(report, {
        signal: controller.signal,
        beforeSave: () => dashboard.verifyReportAccess(report, controller.signal),
      });
      if (!controller.signal.aborted && currentContext.current === key)
        setExportState({ key, pending: false, error: null, success: true });
    } catch (error) {
      if (!controller.signal.aborted && currentContext.current === key)
        setExportState({
          key,
          pending: false,
          error:
            error instanceof ProfessionalError || error instanceof PatientObservationError
              ? error.message
              : "Não foi possível exportar o relatório. Tente novamente.",
          success: false,
        });
    } finally {
      controller.abort();
      if (exportFlight.current?.controller === controller)
        exportFlight.current = null;
    }
  }

  return (
    <div className="space-y-6">
      <section
        className="surface p-5 sm:p-6"
        aria-labelledby="professional-invite-title"
      >
        <div className="mb-4 flex items-center gap-3">
          <Link2 size={21} className="text-brand-600" aria-hidden="true" />
          <div>
            <h2
              id="professional-invite-title"
              className="text-lg font-semibold"
            >
              Vincular paciente
            </h2>
            <p id={descriptionId} className="mt-1 text-sm text-stone-600">
              Informe o código de seis dígitos enviado pelo responsável. O
              convite é válido por 10 minutos e pode ser utilizado uma vez.
            </p>
          </div>
        </div>
        <form
          onSubmit={redeem}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="sm:max-w-64">
            <label htmlFor={codeId} className="mb-2 block text-sm font-medium">
              Código do convite
            </label>
            <input
              id={codeId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{6}"
              maxLength={6}
              className="input-field font-mono tracking-[0.3em]"
              placeholder="000000"
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              aria-describedby={descriptionId}
              disabled={preview || !userId || dashboard.redeeming}
              required
            />
          </div>
          <button
            type="submit"
            className="button-primary"
            disabled={
              preview || !userId || dashboard.redeeming || code.length !== 6
            }
          >
            {dashboard.redeeming && (
              <LoaderCircle
                size={17}
                className="animate-spin"
                aria-hidden="true"
              />
            )}
            {dashboard.redeeming ? "Vinculando…" : "Vincular paciente"}
          </button>
        </form>
        {preview && (
          <p className="mt-3 text-sm text-stone-600">
            Entre na sua conta para resgatar convites. Os pacientes abaixo são
            fictícios.
          </p>
        )}
        {dashboard.redeemError && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800"
          >
            {dashboard.redeemError}
          </p>
        )}
        {dashboard.redeemSuccess && (
          <p
            role="status"
            className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"
          >
            {dashboard.redeemSuccess}
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <section
          className="surface self-start p-5"
          aria-labelledby="professional-patients-title"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2
              id="professional-patients-title"
              className="flex items-center gap-2 font-semibold"
            >
              <Users size={19} className="text-brand-600" aria-hidden="true" />
              Pacientes vinculados
            </h2>
            <button
              type="button"
              className="rounded-xl p-2 text-brand-600 hover:bg-brand-50"
              onClick={dashboard.reload}
              aria-label="Atualizar pacientes"
              disabled={dashboard.loading}
            >
              <RefreshCw size={17} aria-hidden="true" />
            </button>
          </div>
          {dashboard.loading ? (
            <p role="status" className="text-sm text-stone-600">
              Carregando pacientes…
            </p>
          ) : dashboard.error ? (
            <div>
              <p role="alert" className="text-sm text-red-800 dark:text-red-300">
                {dashboard.error}
              </p>
              <button
                type="button"
                className="button-secondary mt-3"
                onClick={dashboard.reload}
              >
                Tentar novamente
              </button>
            </div>
          ) : !dashboard.patients.length ? (
            <p className="text-sm leading-6 text-stone-600">
              Nenhum paciente vinculado. Utilize um convite do responsável para
              começar.
            </p>
          ) : (
            <ul className="space-y-2">
              {dashboard.patients.map((patient) => (
                <li key={patient.id}>
                  <button
                    type="button"
                    aria-pressed={dashboard.selectedPatient?.id === patient.id}
                    onClick={() => dashboard.setSelectedId(patient.id)}
                    className={`w-full rounded-2xl border px-4 py-3 text-left text-sm font-medium break-words ${dashboard.selectedPatient?.id === patient.id ? "border-brand-600 bg-brand-50 text-brand-700" : "border-transparent text-stone-700 hover:bg-stone-50"}`}
                  >
                    {patient.nome}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className="min-w-0 space-y-5"
          aria-label="Acompanhamento do paciente"
        >
          {!dashboard.selectedPatient ? (
            <div className="surface p-8 text-center">
              <ClipboardList
                size={30}
                className="mx-auto mb-3 text-brand-600"
                aria-hidden="true"
              />
              <h2 className="text-lg font-semibold">
                Acompanhamento de comunicação
              </h2>
              <p className="mt-2 text-sm text-stone-600">
                Selecione um paciente vinculado para consultar os registros e
                exportar o relatório.
              </p>
            </div>
          ) : (
            <>
              {!preview && userId && authorizedBoardId && (
                testOpen ? (
                  boardState.status === "ready" && boardState.board ? (
                    <ProfessionalBoardTest key={`test-${authorizedBoardId}`} patientId={authorizedBoardId}
                      patientName={dashboard.selectedPatient.nome} board={boardState.board} onExit={() => setTestBoardId(null)} />
                  ) : (
                    <div className="surface space-y-3 p-5">
                      {boardState.status === "error"
                        ? <p role="alert" className="text-sm text-red-800">Não foi possível abrir a prancha. Atualize os pacientes para conferir o vínculo.</p>
                        : <p role="status" className="text-sm">Carregando a prancha para teste…</p>}
                      <button type="button" className="button-secondary" onClick={() => setTestBoardId(null)}>Desativar modo de teste</button>
                    </div>
                  )
                ) : (
                  <>
                    <LinkedPatientBoardPanel
                      key={authorizedBoardId}
                      patientId={authorizedBoardId}
                      patientName={dashboard.selectedPatient.nome}
                      userId={userId}
                      open={editorOpen}
                      onToggle={(open) => setEditingBoardId(open ? authorizedBoardId : null)}
                      state={boardState}
                    />
                    <button type="button" className="button-secondary" onClick={() => {
                      setEditingBoardId(null);
                      setTestBoardId(authorizedBoardId);
                    }}>Ativar modo de teste</button>
                  </>
                )
              )}
              {!preview && userId && !authorizedBoardId && (
                <p className="surface p-4 text-sm text-stone-700">
                  A personalização e o teste da prancha ficam disponíveis quando o responsável autoriza o acesso.
                </p>
              )}
              <div className="surface space-y-4 p-5 sm:p-6">
                <h2 className="text-xl font-semibold break-words">{dashboard.selectedPatient.nome}</h2>
                <BrazilianDateFields dates={dashboard.dates} onChange={dashboard.setDates} error={dashboard.periodError} />
                <div className="flex flex-wrap items-end gap-3">
                  <label className="grid min-w-0 flex-1 gap-2 text-sm font-medium">
                    Tipo de relatório
                    <select className="input-field" value={model} onChange={(event) => setModel(event.target.value as ReportModel)}>
                      <option value="summary">Relatório resumido</option>
                      <option value="detailed">Relatório detalhado</option>
                    </select>
                  </label>
                  <button type="button" className="button-primary" onClick={() => void exportReport()}
                    disabled={dashboard.loading || dashboard.summaryLoading || Boolean(dashboard.summaryError || dashboard.periodError) || pendingExport}>
                    {pendingExport ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}
                    {pendingExport ? "Preparando PDF…" : "Exportar PDF"}
                  </button>
                </div>
                {exportError && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{exportError}</p>}
                {exportSuccess && <p role="status" className="text-sm text-emerald-800">Relatório PDF exportado.</p>}
              </div>

              <p className="text-sm text-stone-700">Os registros mostram como a prancha foi usada. A frequência, por si só, não indica evolução clínica.</p>
              {dashboard.summaryLoading && <p role="status" className="surface p-5 text-sm text-stone-600">Carregando indicadores…</p>}
              {dashboard.summaryError && <div className="surface space-y-3 p-5">
                <p role="alert" className="text-sm text-red-800 dark:text-red-300">{dashboard.summaryError}</p>
                <button type="button" className="button-secondary" onClick={dashboard.reload}>Tentar novamente</button>
              </div>}
              {dashboard.summary && (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    ["Seleções de símbolos", dashboard.summary.selections],
                    ["Mensagens reproduzidas", dashboard.summary.messages],
                    ["Símbolos diferentes utilizados", dashboard.summary.symbols],
                    ["Categorias utilizadas", dashboard.summary.categories],
                    ["Dias com registros", dashboard.summary.daysWithRecords],
                  ].map(([label, value]) => (
                    <div key={label} className="surface p-5">
                      <p className="text-2xl font-semibold">{value}</p>
                      <p className="mt-1 text-sm text-stone-600">{label}</p>
                    </div>
                  ))}
                </div>
              )}
              {!dashboard.periodError && (
                <label className="grid max-w-sm gap-2 text-sm font-medium">
                  Visualização do acompanhamento
                  <select className="input-field" value={view} onChange={(event) => setView(event.target.value as typeof view)}>
                    <option value="summary">Visão resumida</option>
                    <option value="records">Registros detalhados</option>
                  </select>
                </label>
              )}
              {showHistory ? (
                <ProfessionalActivityHistory key={dashboard.contextKey} patient={dashboard.selectedPatient}
                  period={dashboard.period} preview={preview} catalog={historyCatalog} />
              ) : dashboard.summary && (
                <>
                  <DailyActivityChart period={dashboard.period} byDay={dashboard.summary.byDay} />
                  {dashboard.summary.legacy > 0 && (
                    <p className="text-xs text-stone-600">Os registros sem tipo confirmado podem ser consultados nos registros detalhados.</p>
                  )}
                </>
              )}
              {!preview && userId && (
                <PronunciationRecordings key={`recordings-${dashboard.selectedPatient.id}`} patientId={dashboard.selectedPatient.id}
                  observationPeriod={dashboard.periodError ? null : dashboard.period} />
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
