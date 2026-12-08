import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ClipboardList,
  Copy,
  Download,
  Grid2X2,
  Link2,
  LoaderCircle,
  Plus,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import { useProfessionalDashboard } from "../hooks/useProfessionalDashboard";
import { applyPatientBoard } from "../lib/boardPresentation";
import { usePatientBoard } from "../lib/patientBoard";
import { PatientObservationError } from "../lib/patientObservations";
import { downloadPatientReport, type ReportModel } from "../lib/patientReport";
import { ProfessionalError } from "../lib/professional";
import { readProfessionalCache, writeProfessionalCache } from "../offline/professionalCache";
import { BrazilianDateFields } from "./BrazilianDateFields";
import { DailyActivityChart, HourlyActivityChart } from "./ActivityViews";
import { LinkedPatientBoardPanel } from "./PatientBoardPanel";
import { ProfessionalActivityHistory } from "./ProfessionalActivityHistory";
import { ProfessionalBoardSession } from "./ProfessionalBoardSession";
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
  const [showCreatePatient, setShowCreatePatient] = useState(false);
  const [newPatientName, setNewPatientName] = useState("");
  const [creatingPatient, setCreatingPatient] = useState(false);
  const [createPatientError, setCreatePatientError] = useState<string | null>(null);
  const [view, setView] = useState<"summary" | "records">("summary");
  const [model, setModel] = useState<ReportModel>("summary");
  const [editingBoardId, setEditingBoardId] = useState<string | null>(null);
  const [testBoardId, setTestBoardId] = useState<string | null>(null);
  const [sessionBoardId, setSessionBoardId] = useState<string | null>(null);
  const [deleteState, setDeleteState] = useState<{ id: string; pending: boolean; error: string | null } | null>(null);
  const [cloneSourceId, setCloneSourceId] = useState("");
  const [cloning, setCloning] = useState(false);
  const [cloneStatus, setCloneStatus] = useState<{ message: string; error: boolean } | null>(null);
  const [cachedBoard, setCachedBoard] = useState<{ patientId: string; board: NonNullable<ReturnType<typeof usePatientBoard>["board"]> } | null>(null);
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
  const newPatientInputId = useId();
  const cloneSelectId = useId();
  const pendingExport = exportState.key === exportKey && exportState.pending;
  const exportError = exportState.key === exportKey ? exportState.error : null;
  const exportSuccess = exportState.key === exportKey && exportState.success;
  const authorizedBoardId = dashboard.selectedPatient?.board_access ? dashboard.selectedPatient.id : null;
  const editorOpen = authorizedBoardId !== null && editingBoardId === authorizedBoardId && !dashboard.offlineSnapshot;
  const testOpen = authorizedBoardId !== null && testBoardId === authorizedBoardId;
  const sessionOpen = authorizedBoardId !== null && sessionBoardId === authorizedBoardId;
  const showHistory = view === "records" && !dashboard.periodError;
  const boardState = usePatientBoard(
    authorizedBoardId,
    preview ? "demo-profissional" : userId,
    editorOpen || testOpen || sessionOpen || showHistory,
  );
  const activeBoard = boardState.status === "ready" && boardState.board
    ? boardState.board
    : (dashboard.offlineSnapshot && cachedBoard?.patientId === authorizedBoardId ? cachedBoard.board : null);
  const historyBoard = authorizedBoardId && showHistory ? activeBoard : null;
  const historyCatalog = useMemo(() => historyBoard
    ? new Map(applyPatientBoard(historyBoard, true).map((item) => [item.id, item]))
    : undefined, [historyBoard]);
  const otherBoardPatients = useMemo(() => dashboard.patients.filter(
    (patient) => patient.id !== authorizedBoardId && patient.board_access,
  ), [dashboard.patients, authorizedBoardId]);
  const isTargetBoardEmpty = Boolean(
    activeBoard &&
    activeBoard.settingsVersion === 0 &&
    activeBoard.symbols.length === 0 &&
    activeBoard.overrides.length === 0,
  );

  useEffect(() => () => {
    if (exportFlight.current?.key === exportKey) {
      exportFlight.current.controller.abort();
      exportFlight.current = null;
    }
  }, [exportKey]);

  useEffect(() => {
    setEditingBoardId(null);
    setTestBoardId(null);
    setSessionBoardId(null);
    setCloneSourceId("");
    setCloneStatus(null);
  }, [authorizedBoardId]);

  useEffect(() => {
    if (!preview && userId && authorizedBoardId && boardState.status === "ready" && boardState.board) {
      void writeProfessionalCache(userId, `board:${authorizedBoardId}`, boardState.board);
    }
  }, [preview, userId, authorizedBoardId, boardState.status, boardState.board]);

  useEffect(() => {
    if (preview || !userId || !authorizedBoardId || !dashboard.offlineSnapshot) {
      setCachedBoard(null);
      return;
    }
    let active = true;
    void readProfessionalCache<NonNullable<typeof boardState.board>>(userId, `board:${authorizedBoardId}`)
      .then((board) => {
        if (active && board) setCachedBoard({ patientId: authorizedBoardId, board });
      });
    return () => { active = false; };
  }, [preview, userId, authorizedBoardId, dashboard.offlineSnapshot]);

  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await dashboard.redeem(code)) setCode("");
  }

  async function createPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creatingPatient) return;
    setCreatingPatient(true);
    setCreatePatientError(null);
    try {
      await dashboard.createPatient(newPatientName);
      setNewPatientName("");
      setShowCreatePatient(false);
    } catch (error) {
      setCreatePatientError(
        error instanceof ProfessionalError
          ? error.message
          : "Não foi possível criar o paciente. Tente novamente.",
      );
    } finally {
      setCreatingPatient(false);
    }
  }

  async function deletePatient(patient: (typeof dashboard.patients)[number]) {
    if (deleteState?.pending) return;
    setDeleteState({ id: patient.id, pending: true, error: null });
    try {
      await dashboard.deletePatient(patient);
      setDeleteState(null);
    } catch (error) {
      setDeleteState({
        id: patient.id,
        pending: false,
        error: error instanceof ProfessionalError ? error.message : "Não foi possível excluir o paciente. Tente novamente.",
      });
    }
  }

  async function cloneBoard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authorizedBoardId || !cloneSourceId || !activeBoard || cloning) return;
    setCloning(true);
    setCloneStatus(null);
    try {
      await dashboard.duplicateBoard(cloneSourceId, authorizedBoardId, activeBoard.settingsVersion);
      boardState.reload();
      setCloneSourceId("");
      setCloneStatus({ message: "Prancha duplicada para este paciente.", error: false });
    } catch (error) {
      setCloneStatus({
        message: error instanceof ProfessionalError ? error.message : "Não foi possível duplicar a prancha.",
        error: true,
      });
    } finally {
      setCloning(false);
    }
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
            fictícios e podem ter pranchas editadas nesta demonstração.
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

      {dashboard.offlineSnapshot && (
        <p role="status" className="surface p-4 text-sm text-stone-700">
          Sem conexão no momento · Exibindo a última cópia protegida desta sessão (somente leitura).
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <section
          className="surface self-start p-5 space-y-4"
          aria-labelledby="professional-patients-title"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="professional-patients-title"
              className="flex items-center gap-2 font-semibold"
            >
              <Users size={19} className="text-brand-600" aria-hidden="true" />
              Pacientes vinculados
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="rounded-xl p-2 text-brand-600 hover:bg-brand-50"
                onClick={() => {
                  setCreatePatientError(null);
                  setShowCreatePatient((open) => !open);
                }}
                aria-label="Novo paciente"
                aria-expanded={showCreatePatient}
                disabled={(!preview && !userId) || dashboard.offlineSnapshot}
              >
                <Plus size={18} aria-hidden="true" />
              </button>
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
          </div>

          {showCreatePatient && (
            <form onSubmit={(event) => void createPatient(event)} className="space-y-3 rounded-2xl border border-stone-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={newPatientInputId} className="text-sm font-medium">
                  Novo paciente
                </label>
                <button
                  type="button"
                  className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
                  aria-label="Fechar cadastro de paciente"
                  onClick={() => setShowCreatePatient(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <input
                id={newPatientInputId}
                type="text"
                className="input-field"
                placeholder="Nome do paciente"
                maxLength={80}
                value={newPatientName}
                onChange={(event) => setNewPatientName(event.target.value)}
                disabled={creatingPatient}
                required
              />
              {createPatientError && (
                <p role="alert" className="text-xs text-red-800">{createPatientError}</p>
              )}
              <button
                type="submit"
                className="button-primary w-full"
                disabled={creatingPatient || !newPatientName.trim()}
              >
                {creatingPatient ? "Criando…" : "Criar paciente"}
              </button>
            </form>
          )}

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
              Nenhum paciente ainda. Crie um paciente individualizado ou utilize um convite do responsável.
            </p>
          ) : (
            <ul className="space-y-2">
              {dashboard.patients.map((patient) => (
                <li key={patient.id} className="space-y-1">
                  <button
                    type="button"
                    aria-pressed={dashboard.selectedPatient?.id === patient.id}
                    onClick={() => dashboard.setSelectedId(patient.id)}
                    className={`w-full rounded-2xl border px-4 py-3 text-left text-sm font-medium break-words ${dashboard.selectedPatient?.id === patient.id ? "border-brand-600 bg-brand-50 text-brand-700" : "border-transparent text-stone-700 hover:bg-stone-50"}`}
                  >
                    {patient.nome}
                  </button>
                  <p className="px-4 text-xs text-stone-600">
                    {patient.usuario_id === userId || patient.usuario_id === "demo-profissional"
                      ? "Prancha individual"
                      : patient.board_access
                        ? "Prancha autorizada"
                        : "Somente histórico"}
                  </p>
                  {dashboard.selectedPatient?.id === patient.id && !dashboard.offlineSnapshot
                    && (patient.usuario_id === userId || patient.usuario_id === "demo-profissional") && (
                    deleteState?.id === patient.id ? (
                      <div role="group" aria-label={`Excluir ${patient.nome}`} className="space-y-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm">
                        <p>Excluir <strong className="break-words">{patient.nome}</strong>? A prancha, o histórico, as gravações e as observações serão apagados e não poderão ser recuperados.</p>
                        {deleteState.error && <p role="alert" className="text-red-800">{deleteState.error}</p>}
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className="button-secondary" disabled={deleteState.pending} onClick={() => setDeleteState(null)}>Cancelar</button>
                          <button type="button" className="button-secondary text-red-800" disabled={deleteState.pending} onClick={() => void deletePatient(patient)}>
                            {deleteState.pending ? "Excluindo…" : "Excluir definitivamente"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" className="min-h-11 px-4 text-sm font-semibold text-red-800 underline underline-offset-4"
                        onClick={() => setDeleteState({ id: patient.id, pending: false, error: null })}>Excluir paciente</button>
                    )
                  )}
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
                Selecione um paciente vinculado ou crie um novo perfil para personalizar a prancha e consultar os registros.
              </p>
            </div>
          ) : (
            <>
              {(preview || userId) && authorizedBoardId && (
                sessionOpen ? (
                  activeBoard ? (
                    <ProfessionalBoardSession
                      key={`session-${authorizedBoardId}`}
                      patientId={authorizedBoardId}
                      patientName={dashboard.selectedPatient.nome}
                      board={activeBoard}
                      offlineSnapshot={dashboard.offlineSnapshot}
                      onRecordSelection={(pictogram, sessionId) => dashboard.recordBoardSelection(authorizedBoardId, pictogram, sessionId)}
                      onRecordPlayback={(message, sessionId) => dashboard.recordBoardPlayback(authorizedBoardId, message, sessionId)}
                      onBoardChanged={boardState.reload}
                      onExit={() => setSessionBoardId(null)}
                    />
                  ) : (
                    <div className="surface space-y-3 p-5">
                      {boardState.status === "error"
                        ? <p role="alert" className="text-sm text-red-800">Não foi possível abrir a prancha. Atualize os pacientes para conferir o vínculo.</p>
                        : <p role="status" className="text-sm">Carregando a prancha do paciente…</p>}
                      <button type="button" className="button-secondary" onClick={() => setSessionBoardId(null)}>Fechar prancha</button>
                    </div>
                  )
                ) : testOpen ? (
                  activeBoard ? (
                    <ProfessionalBoardTest
                      key={`test-${authorizedBoardId}`}
                      patientId={authorizedBoardId}
                      patientName={dashboard.selectedPatient.nome}
                      board={activeBoard}
                      onExit={() => setTestBoardId(null)}
                    />
                  ) : (
                    <div className="surface space-y-3 p-5">
                      {boardState.status === "error"
                        ? <p role="alert" className="text-sm text-red-800">Não foi possível abrir a prancha. Atualize os pacientes para conferir o vínculo.</p>
                        : <p role="status" className="text-sm">Carregando a prancha para teste…</p>}
                      <button type="button" className="button-secondary" onClick={() => setTestBoardId(null)}>Desativar modo de teste</button>
                    </div>
                  )
                ) : (
                  <div className="space-y-3">
                    {!dashboard.offlineSnapshot && (
                      <LinkedPatientBoardPanel
                        key={authorizedBoardId}
                        patientId={authorizedBoardId}
                        patientName={dashboard.selectedPatient.nome}
                        userId={preview ? "demo-profissional" : userId!}
                        open={editorOpen}
                        onToggle={(open) => setEditingBoardId(open ? authorizedBoardId : null)}
                        state={boardState}
                      />
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="button-primary"
                        onClick={() => {
                          setEditingBoardId(null);
                          setTestBoardId(null);
                          setSessionBoardId(authorizedBoardId);
                        }}
                      >
                        <Grid2X2 size={17} aria-hidden="true" /> Usar prancha
                      </button>
                      <button
                        type="button"
                        className="button-secondary"
                        onClick={() => {
                          setEditingBoardId(null);
                          setSessionBoardId(null);
                          setTestBoardId(authorizedBoardId);
                        }}
                      >
                        Ativar modo de teste
                      </button>
                    </div>
                    {editorOpen && isTargetBoardEmpty && otherBoardPatients.length > 0 && (
                      <form onSubmit={(event) => void cloneBoard(event)} className="surface flex flex-wrap items-end gap-3 p-4">
                        <label htmlFor={cloneSelectId} className="grid min-w-48 flex-1 gap-1.5 text-sm font-medium">
                          <span>Duplicar prancha de outro paciente</span>
                          <select
                            id={cloneSelectId}
                            className="input-field"
                            value={cloneSourceId}
                            onChange={(event) => setCloneSourceId(event.target.value)}
                            disabled={cloning}
                          >
                            <option value="">Escolha um paciente de origem</option>
                            {otherBoardPatients.map((patient) => (
                              <option key={patient.id} value={patient.id}>{patient.nome}</option>
                            ))}
                          </select>
                        </label>
                        <button type="submit" className="button-secondary" disabled={!cloneSourceId || cloning}>
                          <Copy size={16} aria-hidden="true" /> {cloning ? "Duplicando…" : "Duplicar prancha"}
                        </button>
                        {cloneStatus && (
                          <p role={cloneStatus.error ? "alert" : "status"} className={`w-full text-sm ${cloneStatus.error ? "text-red-800" : "text-emerald-800"}`}>
                            {cloneStatus.message}
                          </p>
                        )}
                      </form>
                    )}
                  </div>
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
                  <HourlyActivityChart hours={dashboard.summary.hours} words={dashboard.summary.words} />
                  {dashboard.summary.legacy > 0 && (
                    <p className="text-xs text-stone-600">Os registros sem tipo confirmado podem ser consultados nos registros detalhados.</p>
                  )}
                </>
              )}
              {!preview && userId && (
                <PronunciationRecordings key={`recordings-${dashboard.selectedPatient.id}`} patientId={dashboard.selectedPatient.id} ownPatient={dashboard.selectedPatient.usuario_id === userId} catalog={historyCatalog && [...historyCatalog.values()]}
                  observationPeriod={dashboard.periodError ? null : dashboard.period} />
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
