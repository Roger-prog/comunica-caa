import { DeviceSettings, Connectivity } from "./offline/DeviceSettings";
import { retain, keyFor } from "./offline/session";
import { useOnline } from "./offline/network";
import { ProfessionalAccountSection } from "./components/ProfessionalAccountSection";
import { GuardianLinks, LinkGuardian, useGuardianAccess } from "./components/GuardianLinks";
import { rolesForPath } from "./auth/authRouting";
import { accountRoleNames } from "./auth/authTypes";
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  Check,
  ChevronRight,
  Clock3,
  Grid2X2,
  LoaderCircle,
  LogOut,
  House,
  Plus,
  Settings2,
  ShieldCheck,
  Volume2,
  X,
  Stethoscope,
} from "lucide-react";
import { useAuth } from "./auth/AuthProvider";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { CommunicationBoard } from "./components/CommunicationBoard";
import { ChildModePinDialog } from "./components/ChildModePinDialog";
import { Evolution, History } from "./components/ActivityViews";
const PronunciationRecordings=lazy(()=>import("./components/PronunciationRecordings").then(m=>({default:m.PronunciationRecordings})));
import { DEFAULT_BOARD_VOICE, isOnlineVoice, ONLINE_VOICES } from "./lib/onlineVoices";
import { useSpeech } from "./hooks/useSpeech";
import { useWorkspace } from "./hooks/useWorkspace";
import { useChildMode } from "./hooks/useChildMode";
import { PatientInvitation } from "./components/PatientInvitation";
const PatientBoardPanel=lazy(()=>import("./components/PatientBoardPanel").then(m=>({default:m.PatientBoardPanel})));
import { HistoryControls } from "./components/HistoryControls";
import { SettingsSections } from "./components/SettingsSections";
import { applyPatientBoard } from "./lib/boardPresentation";
import { saveBoardSettings, usePatientBoard } from "./lib/patientBoard";
import { SpeechFeedback } from "./components/SpeechFeedback";
import { LOCAL_SPEECH_VOICE } from "./lib/speechEngine";
import { DigoHome } from "./components/DigoHome";
import digoLogo from "./assets/digo/logo.png";
import { DemoConnections } from "./components/DemoConnections";
import { PersonalProfile } from "./components/PersonalProfile";

const ProfessionalDashboard = lazy(() =>
  import("./components/ProfessionalDashboard").then((module) => ({
    default: module.ProfessionalDashboard,
  })),
);

type View = "home" | "board" | "evolution" | "history" | "settings" | "professional" | "account";
const viewPaths: Record<View, string> = {
  home: "/inicio",
  board: "/prancha",
  evolution: "/evolucao",
  history: "/historico",
  settings: "/ajustes",
  professional: "/profissional",
  account: "/meu-perfil",
};
type Preferences = { voiceURI: string; rate: number; largeCards: boolean };
type ChildModeState = ReturnType<typeof useChildMode>;
const ignoreEvent = () => {};
const accountView = {
  label: "Meu perfil e conta",
  title: "Meu perfil e conta",
  description: "Gerencie seus dados, tipos de perfil e validação profissional.",
};
const navigation = [
  {
    id: "home" as const,
    label: "Início",
    Icon: House,
    title: "Seu espaço de comunicação",
    description: "Do seu jeito, no seu ritmo.",
  },
  {
    id: "board" as const,
    label: "Minha prancha",
    Icon: Grid2X2,
    title: "Prancha de comunicação",
    description: "",
  },
  {
    id: "evolution" as const,
    label: "Evolução",
    Icon: Activity,
    title: "Pequenos passos, novas conexões",
    description: "Acompanhe o uso dos símbolos com clareza.",
  },
  {
    id: "history" as const,
    label: "Histórico",
    Icon: Clock3,
    title: "As expressões de cada dia",
    description: "Revisite as comunicações registradas na prancha.",
  },
  {
    id: "settings" as const,
    label: "Ajustes",
    Icon: Settings2,
    title: "Do seu jeito",
    description: "Personalize a prancha e gerencie vínculos, privacidade e sua conta.",
  },
  {
    id: "account" as const,
    label: "Perfil",
    Icon: ShieldCheck,
    title: "Meu perfil e conta",
    description: "Dados pessoais e segurança da conta.",
  },
  {
    id: "professional" as const,
    label: "Profissional",
    Icon: Stethoscope,
    title: "Acompanhamento profissional",
    description:
      "Vincule pacientes por convite, consulte o histórico e exporte relatórios.",
  },
];

export default function Workspace({
  preview,
  childMode,
}: {
  preview: boolean;
  childMode: ChildModeState;
}) {
  const { user, session, signOut, retrySession } = useAuth();
  const routeTo = useNavigate();
  const location = useLocation();
  const online = useOnline();
  const canManageChildren = preview || user?.role === "responsavel";
  const workspace = useWorkspace(
    canManageChildren ? (session?.user ?? null) : null,
    preview,
    canManageChildren,
  );
  const { isChildMode } = childMode;
  const requestedPath = location.pathname
    .replace(/\/$/, "");
  const requestedView = (Object.keys(viewPaths) as View[]).find(
    (key) => viewPaths[key] === requestedPath,
  );
  const view: View = isChildMode || (!online && canManageChildren) ? "board" : (requestedView ?? "board");
  const showProfessionalNavigation = view === "professional" ||
    (view === "account" && !preview && user?.role === "fonoaudiologo");
  const showPatientControls = online && canManageChildren && !showProfessionalNavigation && view !== "account";
  const [preferences, setPreferences] = useState<Preferences>({ voiceURI: DEFAULT_BOARD_VOICE, rate: 1, largeCards: false });
  const patientId = canManageChildren ? workspace.selectedChild?.id : undefined;
  const patientIsOwned = Boolean(patientId && workspace.selectedChild?.usuario_id === user?.id);
  const realGuardianAccess = useGuardianAccess(preview ? undefined : patientId, patientIsOwned);
  const guardianAccess = preview ? null : realGuardianAccess;
  const patientBoard = usePatientBoard(patientId, session?.user.id, Boolean(patientId), preview);
  const boardCatalog = useMemo(() => applyPatientBoard(patientBoard.board), [patientBoard.board]);
  const historyCatalog = useMemo(() => view === "history"
    ? applyPatientBoard(patientBoard.board, true) : undefined, [patientBoard.board, view]);
  const savedSettings = patientBoard.board?.settings;
  const recordHistory = preview || !patientId || (guardianAccess?.can_edit && savedSettings?.historyRecording === true);
  const initialBoardPending = (workspace.loading && !workspace.selectedId) ||
    Boolean(patientId && !patientBoard.board);
  const chosenVoice = savedSettings?.voiceURI ?? preferences.voiceURI;
  // The demonstration has no account, so it speaks with the device.
  const boardVoice = preview && isOnlineVoice(chosenVoice) ? "" : chosenVoice;
  const boardRate = savedSettings?.rate ?? preferences.rate;
  const [testPatientId, setTestPatientId] = useState<string | null>(null);
  const boardTestActive = view === "board" && testPatientId !== null && testPatientId === patientId;
  const canActivateBoardTest = Boolean(patientId && (preview || guardianAccess?.can_edit) && patientBoard.status === "ready");
  const activityEnabled = recordHistory && !boardTestActive;
  const speech = useSpeech(undefined, `${view}/${workspace.selectedId}/${boardVoice}/${boardRate}/${boardTestActive ? "test" : "normal"}`);
  const [showChildForm, setShowChildForm] = useState(false);
  const [childName, setChildName] = useState("");
  const [childError, setChildError] = useState<string | null>(null);
  const [addingChild, setAddingChild] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [exitError, setExitError] = useState<string | null>(null);
  const active = view === "account" ? accountView : navigation.find((item) => item.id === view)!;
  const navigationView = view === "account" ? (showProfessionalNavigation ? "professional" : "settings") : view;
  const displayName = (workspace.profile?.nome ?? user?.name ?? "Minha conta");

  useEffect(() => {
    if (!requestedView || ((isChildMode || (!online && canManageChildren)) && requestedView !== "board")) {
      routeTo(`/prancha`, { replace: true });
    }
  }, [requestedView, isChildMode, online, canManageChildren, routeTo]);

  useEffect(() => {
    document.getElementById("main-content")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view, isChildMode]);

  useEffect(() => {
    if (showChildForm) document.getElementById("child-name")?.focus();
  }, [showChildForm]);

  useEffect(() => {
    if (testPatientId !== null && (view !== "board" || patientId !== testPatientId)) setTestPatientId(null);
  }, [view, patientId, testPatientId]);

  useEffect(() => {
    if (!preview && user && view === "board" && !initialBoardPending && !boardTestActive)
      retain({account:user.id, profile:patientId, catalog:boardCatalog, settings:savedSettings});
  }, [preview,user,view,initialBoardPending,boardTestActive,patientId,boardCatalog,savedSettings]);

  function navigate(next: View) {
    if (isChildMode) return;
    speech.stop();
    routeTo(`${viewPaths[next]}`);
  }

  function navigateBoardView(boardView?: "quick" | "favorites") {
    if (isChildMode) return;
    speech.stop();
    routeTo(boardView ? `/prancha?view=${boardView}` : "/prancha");
  }

  function startChildMode() {
    speech.stop();
    setShowChildForm(false);
    routeTo(`/prancha`, { replace: true });
    childMode.start();
  }

  function toggleBoardTest() {
    if (!patientId || isChildMode || (!boardTestActive && !canActivateBoardTest)) return;
    speech.stop();
    setTestPatientId(boardTestActive ? null : patientId);
  }

  async function addChild(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddingChild(true);
    setChildError(null);
    try {
      await workspace.addChild(childName);
      speech.stop();
      setChildName("");
      setShowChildForm(false);
    } catch (cause) {
      setChildError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível criar o perfil.",
      );
    } finally {
      setAddingChild(false);
    }
  }

  async function exit() {
    if (isChildMode) return;
    speech.stop();
    setLeaving(true);
    setExitError(null);
    try {
      await signOut();
      routeTo("/login", { replace: true });
    } catch (cause) {
      setExitError(
        cause instanceof Error ? cause.message : "Não foi possível sair.",
      );
    } finally {
      setLeaving(false);
    }
  }

  return (
    <div
      className={
        isChildMode
          ? "min-h-dvh bg-paper communication-mode"
          : "min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]" + (view === "board" ? " workspace-board" : " workspace-dashboard")
      }
    >
      {!isChildMode && online && (
        <>
          <a
            href="#main-content"
            className="sr-only z-50 rounded-xl bg-white px-5 py-3 focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
          >
            Pular para o conteúdo
          </a>
          <aside className="flex flex-col border-b border-stone-200 bg-white p-2.5 sm:p-4 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-r lg:border-b-0 lg:p-7">
            <Link
              to={view === "home" ? "/inicio" : "#main-content"}
              className={view === "board"
                ? "workspace-brand hidden lg:flex"
                : "workspace-brand flex"}
            >
              <div className="workspace-brand-art"><img src={digoLogo} alt="Digo" width="2172" height="724" /></div>
              <span className="workspace-brand-slogan">Do meu jeito, eu digo.</span>
            </Link>

            <nav
              aria-label="Navegação principal"
              className="grid auto-cols-fr grid-flow-col gap-1 lg:flex lg:flex-col lg:gap-2"
            >
              {navigation
                .filter(({ id }) =>
                  (preview && user?.role === "responsavel" && id === "professional")
                    ? false
                    : (preview || rolesForPath(viewPaths[id])?.includes(user!.role!)),
                )
                .map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    aria-label={label}
                    aria-current={view === id ? "page" : navigationView === id ? "location" : undefined}
                    className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-1 text-xs font-semibold sm:min-h-14 sm:flex-row sm:gap-2 sm:px-2 sm:py-3 sm:text-sm lg:justify-start lg:gap-3 lg:px-4 ${navigationView === id ? "bg-brand-50 text-brand-700" : "text-stone-600 hover:bg-stone-50"}`}
                  >
                    <Icon size={20} className="shrink-0" aria-hidden="true" />
                    <span className="max-w-full text-xs leading-tight [overflow-wrap:anywhere] sm:text-sm">
                      {label}
                    </span>
                    {navigationView === id && (
                      <ChevronRight
                        size={16}
                        className="ml-auto hidden lg:block"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                ))}
            </nav>
            <div className="mt-auto hidden lg:block">
              <div className="mb-6 rounded-2xl bg-[color:var(--workspace-sidebar-note,var(--color-brand-50))] p-4">
                <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100 text-brand-600">
                  <ShieldCheck size={19} aria-hidden="true" />
                </span>
                <p className="text-sm font-semibold">
                  Seu espaço de comunicação
                </p>
                <p className="mt-2 text-xs leading-5 text-stone-500">
                  Comunicar é participar. No seu ritmo, do seu jeito.
                </p>
              </div>
              <div className="border-t border-stone-100 pt-5">
                <button
                  type="button"
                  className="workspace-profile-button"
                  onClick={() => routeTo("/meu-perfil")}
                  aria-label={`Abrir Meu perfil de ${displayName}`}
                >
                  <span className="workspace-profile-avatar" aria-hidden="true">
                    {displayName.slice(0, 1).toLocaleUpperCase("pt-BR")}
                  </span>
                  <span className="workspace-profile-copy">
                    <strong title={displayName}>{displayName}</strong>
                    <small>{preview ? "Perfil demonstrativo" : (user?.role === "responsavel" ? "Responsável" : "Fonoaudiólogo / Profissional")}</small>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
                <button
                  onClick={() => void exit()}
                  disabled={leaving || workspace.pendingWrites > 0}
                  className="mt-3 flex min-h-12 items-center gap-2 text-sm text-stone-600"
                >
                  <LogOut size={17} aria-hidden="true" />
                  {leaving
                    ? "Saindo…"
                     : "Sair da conta"}
                </button>
              </div>
            </div>
          </aside>
        </>
      )}

      <div className="min-w-0">
        {!isChildMode && online && (
          <header className={view === "board"
            ? "flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 bg-white/60 px-3 py-1.5 sm:px-5 lg:px-8"
            : "flex flex-wrap items-center justify-between gap-4 border-b border-stone-200/70 bg-white/60 px-5 py-4 sm:px-8 lg:px-10"}>
            <span className={view === "board" ? "hidden text-sm text-stone-500 sm:inline" : "text-sm text-stone-500"}>
              Meu espaço{" "}
              <span aria-hidden="true" className="mx-2">
                /
              </span>
              <span className="font-medium text-ink">{active.label}</span>
            </span>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {view==="board" && <>            {!isChildMode && online && (canActivateBoardTest || boardTestActive) && <div className="flex justify-end">
              <button type="button" className="button-secondary mode-test" onClick={toggleBoardTest}>
                {boardTestActive ? "Desativar modo de teste" : "Ativar modo de teste"}
              </button>
            </div>}
</>}
              {showPatientControls && (
                <>
                  <span
                    className="hidden h-10 w-10 items-center justify-center rounded-full sm:flex bg-[color:var(--workspace-patient-badge,var(--color-brand-100))] text-sm font-bold text-brand-600"
                    aria-hidden="true"
                  >
                    {(workspace.selectedChild?.nome ?? "C")
                      .slice(0, 1)
                      .toLocaleUpperCase("pt-BR")}
                  </span>
                  <label className="sr-only" htmlFor="child-select">
                    Perfil da criança
                  </label>
                  <select
                    id="child-select"
                    className="min-h-12 max-w-36 rounded-xl sm:max-w-52 border border-stone-200 bg-white px-3 text-sm font-medium"
                    value={workspace.selectedId}
                    onChange={(event) => {
                      speech.stop();
                      workspace.setSelectedId(event.target.value);
                    }}
                    disabled={!workspace.children.length || workspace.loading}
                  >
                    {!workspace.children.length && (
                      <option value="">Nenhum perfil</option>
                    )}
                    {workspace.children.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.nome}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="button-secondary min-w-12 px-3"
                    aria-label="Adicionar perfil de criança"
                    onClick={() => setShowChildForm((value) => !value)}
                  >
                    <Plus size={18} aria-hidden="true" />
                  </button>
                </>
              )}
              {showProfessionalNavigation && (
                <span className="text-sm font-medium text-brand-700">
                  Painel do profissional
                </span>
              )}
              <button
                type="button"
                className="button-secondary min-w-12 px-3 lg:hidden"
                aria-label="Sair da conta"
                disabled={leaving || workspace.pendingWrites > 0}
                onClick={() => void exit()}
              >
                <LogOut size={18} aria-hidden="true" />
              </button>
            </div>
          </header>
        )}
        <main
          id="main-content"
          tabIndex={-1}
          className={
            isChildMode
              ? "mx-auto min-h-dvh max-w-[1600px] p-2.5 outline-none sm:p-4"
              : view === "board"
                ? "mx-auto max-w-[1440px] px-3 py-2 outline-none sm:px-5 lg:px-8"
                : "mx-auto max-w-[1440px] px-5 py-7 outline-none sm:px-8 lg:px-10 lg:py-9"
          }
        >
          {!isChildMode && online && (
            <>
              {view === "board" ? <h1 className="sr-only">{active.title}</h1> : <div className="mb-7">

                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl lg:text-[34px]">
                  {active.title}
                </h1>
                <p className="mt-3 text-sm leading-6 text-stone-500 sm:text-base">
                  {!canManageChildren && view === "settings"
                    ? "Confira os dados da sua conta profissional."
                    : active.description}
                </p>
              </div>}
              {showPatientControls && showChildForm && (
                  <form
                    onSubmit={(event) => void addChild(event)}
                    className="surface mb-6 p-5"
                  >
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h2 className="font-semibold">Novo perfil de criança</h2>
                      <button
                        type="button"
                        className="flex h-12 w-12 items-center justify-center rounded-xl hover:bg-stone-50"
                        aria-label="Fechar cadastro de perfil"
                        disabled={addingChild}
                        onClick={() => setShowChildForm(false)}
                      >
                        <X size={20} aria-hidden="true" />
                      </button>
                    </div>
                    <label
                      htmlFor="child-name"
                      className="mb-2 block text-sm font-medium"
                    >
                      Nome ou apelido
                    </label>
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <input
                        id="child-name"
                        className="input-field"
                        autoComplete="off"
                        required
                        maxLength={80}
                        value={childName}
                        onChange={(event) => setChildName(event.target.value)}
                      />
                      <button
                        type="submit"
                        className="button-primary shrink-0"
                        disabled={addingChild || workspace.loading}
                      >
                        {addingChild ? "Salvando…" : "Criar perfil"}
                      </button>
                    </div>
                    {childError && (
                      <p role="alert" className="mt-3 text-sm text-red-800">
                        {childError}
                      </p>
                    )}
                  </form>
                )}
              {workspace.error && (
                <div
                  role="alert"
                  className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
                >
                  <p>{workspace.error}</p>
                  <button
                    type="button"
                    className="button-secondary mt-3"
                    disabled={workspace.loading}
                    onClick={workspace.reload}
                  >
                    Tentar carregar novamente
                  </button>
                </div>
              )}
              {exitError && (
                <p
                  role="alert"
                  className="mb-5 rounded-2xl bg-red-50 p-4 text-sm text-red-800"
                >
                  {exitError}
                </p>
              )}
              {workspace.saveError && (
                <div
                  role="alert"
                  className="mb-5 flex items-center justify-between gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-800"
                >
                  <p>{workspace.saveError}</p>
                  <button
                    type="button"
                    className="shrink-0 p-3"
                    aria-label="Fechar aviso de gravação"
                    onClick={workspace.dismissSaveError}
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>
              )}
              {!preview &&
                showPatientControls &&
                !workspace.children.length &&
                !workspace.loading &&
                !workspace.error && (
                  <div className="mb-6 rounded-2xl border border-brand-100 bg-brand-50 p-5">
                    <h2 className="font-semibold">
                      Vamos criar o primeiro perfil?
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-stone-600">
                      A voz já funciona na prancha. Crie um perfil para salvar
                      as comunicações e acompanhar o histórico.
                    </p>
                    <button
                      type="button"
                      className="button-primary mt-4"
                      onClick={() => setShowChildForm(true)}
                    >
                      <Plus size={17} aria-hidden="true" />
                      Adicionar perfil
                    </button>
                  </div>
                )}
              {workspace.loading && view !== "professional" && (
                <p
                  role="status"
                  className="mb-5 flex items-center gap-2 text-sm text-stone-600"
                >
                  <LoaderCircle
                    size={17}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                  Carregando perfis…
                </p>
              )}
              {workspace.pendingWrites > 0 && (
                <p role="status" className={view === "board" ? "sr-only" : "mb-4 text-xs text-stone-500"}>
                  Salvando{" "}
                  {workspace.pendingWrites === 1
                    ? "atividade"
                    : "atividades"}
                  …
                </p>
              )}
            </>
          )}
          {view === "home" && (
            <DigoHome
              name={user?.name ?? displayName}
              onBoard={() => navigateBoardView()}
              onQuickPhrases={() => navigateBoardView("quick")}
              onFavorites={() => navigateBoardView("favorites")}
              onCustomize={() => routeTo("/ajustes?secao=board")}
              onEvolution={() => navigate("evolution")}
              onConnections={() => routeTo("/ajustes?secao=connections")}
            />
          )}
          {view === "board" && !preview && <Connectivity />}
          {view === "board" && initialBoardPending && patientBoard.status !== "error" && (
            <p role="status" className="surface p-4">Carregando as preferências da prancha…</p>
          )}
          {view === "board" && patientBoard.status === "error" && (
            <div className="surface mb-4 flex flex-wrap items-center gap-3 p-3">
              <p role="alert" className="text-sm text-red-800">
                Não foi possível carregar os símbolos próprios e os ajustes deste perfil.
              </p>
              <button type="button" className="button-secondary" onClick={patientBoard.reload}>
                Recarregar personalização
              </button>
              {isChildMode && (
                <button type="button" className="button-secondary" onClick={childMode.requestUnlock}>
                  Sair do modo comunicação
                </button>
              )}
            </div>
          )}
          {view === "board" && (!initialBoardPending || patientBoard.status==="error" || !online) && <>
            <CommunicationBoard
              onSavePhrase={online && !isChildMode && !boardTestActive && patientId && (preview || guardianAccess?.can_edit) && patientBoard.board ? async text=>{
                const current=patientBoard.board!;
                if(!text.trim() || text.length>150 || current.settings.quickPhrases.length>=24)throw Error("limit");
                await saveBoardSettings(patientId,{...current.settings,quickPhrases:[...current.settings.quickPhrases,{id:crypto.randomUUID(),label:text.slice(0,80),text}]},current.settingsVersion);
                patientBoard.reload();
              }:undefined}
              continuityKey={keyFor(user?.id,patientId)+(boardTestActive?"/test":"")}
              initialView={new URLSearchParams(location.search).get("view") === "quick" || new URLSearchParams(location.search).get("view") === "favorites" ? new URLSearchParams(location.search).get("view") as "quick" | "favorites" : undefined}
              key={`${workspace.selectedId || "unassigned"}/${boardTestActive ? "test" : "normal"}`}
              speech={speech}
              onSelect={online && activityEnabled ? workspace.record : ignoreEvent}
              onPlayback={online && activityEnabled ? workspace.recordMessage : ignoreEvent}
              catalog={boardCatalog}
              settings={savedSettings}
              voiceURI={boardVoice}
              rate={boardRate}
              largeCards={!savedSettings && preferences.largeCards}
              isChildMode={isChildMode}
              testMode={boardTestActive}
              onStartCommunication={online?startChildMode:undefined}
              modePending={workspace.loading}
              onUnlockRequest={() => {
                speech.stop();
                childMode.requestUnlock();
              }}
            />
          </>}
          {view === "evolution" && (
            <Evolution
              key={workspace.selectedId}
              events={workspace.events}
              patientId={patientId}
              loading={workspace.loading}
              recordings={<PronunciationRecordings
                patientId={patientId}
                preview={preview}
                suggestions={workspace.events.slice(0, 8).map((event) => event.rotulo)}
              />}
              onBoard={() => navigate("board")}
            />
          )}
          {view === "history" && (
            <History
              key={workspace.selectedId}
              events={workspace.events}
              loading={workspace.loading}
              catalog={historyCatalog}
              patientId={patientId}
              onBoard={() => navigate("board")}
            />
          )}
          {showProfessionalNavigation && (
            <nav aria-label="Áreas do profissional" className="mb-6 flex flex-wrap gap-2">
              <Link to={`${viewPaths.professional}`} aria-current={view === "professional" ? "page" : undefined}
                className={view === "professional" ? "button-primary" : "button-secondary"}>Acompanhamento de pacientes</Link>
              <Link to={`${viewPaths.account}`} aria-current={view === "account" ? "page" : undefined}
                className={view === "account" ? "button-primary" : "button-secondary"}>Meu perfil e conta</Link>
            </nav>
          )}
          {view === "professional" && (
            <Suspense fallback={<p role="status" className="text-sm text-stone-600">Carregando painel profissional…</p>}>
              <ProfessionalDashboard userId={session?.user.id ?? null} preview={preview} />
            </Suspense>
          )}
          {view === "account" && (user ? (
            <>
            <PersonalProfile
              user={user}
              preview={preview}
              onSaved={retrySession}
              onSignOut={() => void exit()}
            />
            {!preview && <ProfessionalAccountSection user={user} signOut={signOut} onRoleChanged={retrySession} />}
            </>
          ) : (
            <section className="surface max-w-3xl p-6">
              <p className="text-sm text-stone-600">Entre em uma conta real para administrar seus perfis, dados profissionais e exclusão de conta.</p>
            </section>
          ))}
          {view === "settings" && (
            <SettingsSections initialSection={new URLSearchParams(location.search).get("secao")} accountOnly={!canManageChildren} onChange={speech.stop} panels={{
              board: <>
                <section className="settings-category-heading surface" aria-labelledby="settings-personalization-title">
                  <p>Personalização</p>
                  <h2 id="settings-personalization-title">Personalizar minha prancha</h2>
                  <span>Edite símbolos, imagens, favoritos, frases e organização deste perfil.</span>
                </section>
                {!preview && user && session && <DeviceSettings key={"device-"+patientId} account={user.id} profile={patientIsOwned ? patientId : undefined} token={session.access_token} board={patientBoard.board} reload={patientBoard.reload} />}
                {patientId && (preview || guardianAccess?.can_edit) && workspace.selectedChild && (preview || session?.user.id) && (
                  <PatientBoardPanel
                    key={patientId}
                    patientId={patientId}
                    patientName={workspace.selectedChild.nome}
                    userId={preview ? "demo-responsavel" : session!.user.id}
                    state={patientBoard}
                    canDeleteAny={patientIsOwned}
                  />
                )}
                {patientId && guardianAccess && !guardianAccess.can_edit && (
                  <p className="surface p-5 text-sm text-stone-600">A personalização da prancha requer permissão de edição para este perfil.</p>
                )}
                {!patientId && (
                  <>
                    <section
                      className="surface p-6"
                      aria-labelledby="voice-settings"
                    >
                      <h2
                        id="voice-settings"
                        className="mb-2 text-lg font-semibold"
                      >
                        Voz e leitura
                      </h2>
                      <p className="mb-6 text-sm leading-6 text-stone-500">
                        Escolha uma voz em português do Brasil para a prancha. Com as vozes que precisam de internet, o texto falado é enviado à Microsoft e processado no Canadá.
                      </p>
                      <label
                        htmlFor="voice"
                        className="mb-2 block text-sm font-medium"
                      >
                        Voz da prancha
                      </label>
                      <select
                        id="voice"
                        className="input-field"
                        value={preferences.voiceURI}
                        onChange={(event) =>
                          setPreferences({
                            ...preferences,
                            voiceURI: event.target.value,
                          })
                        }
                      >
                        {ONLINE_VOICES.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · precisa de internet</option>)}
                        <option value={LOCAL_SPEECH_VOICE}>Voz local do dispositivo (pt-BR)</option>
                        {speech.voices.map((voice) => (
                          <option key={voice.voiceURI} value={voice.voiceURI}>
                            {voice.name} ({voice.lang})
                          </option>
                        ))}
                      </select>
                      <label
                        htmlFor="rate"
                        className="mt-6 mb-3 block text-sm font-medium"
                      >
                        Velocidade da fala: {preferences.rate.toFixed(1)}×
                      </label>
                      <input
                        id="rate"
                        className="min-h-12 w-full accent-brand"
                        type="range"
                        min="0.5"
                        max="1.5"
                        step="0.1"
                        value={preferences.rate}
                        onChange={(event) =>
                          setPreferences({
                            ...preferences,
                            rate: Number(event.target.value),
                          })
                        }
                      />
                      <button
                        type="button"
                        className="button-secondary mt-4"
                        disabled={!speech.supported}
                        onClick={() =>
                          speech.speak("Olá", { ...preferences, offlineOnly: true })
                        }
                      >
                        <Volume2 size={18} aria-hidden="true" />
                        Testar voz
                      </button>
                      <SpeechFeedback speech={speech} />
                    </section>
                    <section
                      className="surface p-6"
                      aria-labelledby="board-settings"
                    >
                      <h2
                        id="board-settings"
                        className="mb-5 text-lg font-semibold"
                      >
                        Visual da prancha
                      </h2>
                      <label className="flex min-h-12 items-center gap-4">
                        <input
                          type="checkbox"
                          className="h-6 w-6 accent-brand"
                          checked={preferences.largeCards}
                          onChange={(event) =>
                            setPreferences({
                              ...preferences,
                              largeCards: event.target.checked,
                            })
                          }
                        />
                        <span>
                          <span className="block text-sm font-semibold">
                            Símbolos ampliados
                          </span>
                          <span className="mt-1 block text-sm text-stone-500">
                            Cartões maiores, com menos símbolos por linha.
                          </span>
                        </span>
                      </label>
                    </section>
                  </>
                )}
                {!patientId && (
                  <p className="text-xs leading-5 text-stone-500">
                    Preferências de voz e tamanho são salvas somente neste navegador.
                  </p>
                )}
              </>,
              connections: <>
                {(preview || !patientId || patientIsOwned) && (
                  <PatientInvitation key={workspace.selectedId} child={workspace.selectedChild} preview={preview} />
                )}
                {!preview && <LinkGuardian onLinked={(id) => {
                  workspace.setSelectedId(id);
                  workspace.reload();
                }} />}
                {patientId && guardianAccess && <GuardianLinks key={patientId} patientId={patientId} access={guardianAccess} />}
                {preview && <DemoConnections />}
              </>,
              privacy: <>
                {patientId && patientIsOwned && patientBoard.board && (
                  <HistoryControls
                    key={patientId}
                    patientId={patientId}
                    board={patientBoard.board}
                    disabled={patientBoard.status !== "ready" || workspace.pendingWrites > 0}
                    onSettingsSaved={patientBoard.reload}
                    onDelete={workspace.deleteHistory}
                  />
                )}
                {patientId && guardianAccess && (
                  <PronunciationRecordings key={patientId} patientId={patientId} mode="settings" />
                )}
                <section className="surface space-y-3 p-5 sm:p-6" aria-labelledby="settings-privacy">
                  <h2 id="settings-privacy" className="text-lg font-semibold">Privacidade</h2>
                  <p className="text-sm text-stone-600">O titular do perfil administra o histórico, define a retenção de gravações e controla quem pode acessá-las.</p>
                  <Link to="/privacidade" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline underline-offset-4">
                    Consulte a política de privacidade
                  </Link>
                </section>
              </>,
              account: (
                <section
                  className="surface p-6"
                  aria-labelledby="account-settings"
                >
                  <h2 id="account-settings" className="mb-4 text-lg font-semibold">
                    {canManageChildren ? "Conta e perfis" : "Conta profissional"}
                  </h2>
                  <p className="font-medium">{displayName}</p>
                  {user && (
                    <p className="mt-1 break-all text-sm text-stone-500">
                      {user.email}
                    </p>
                  )}
                  {user?.role && !preview && <p className="mt-2 text-sm text-stone-600">
                    Perfil em uso · {accountRoleNames[user.role]}
                  </p>}
                  <p className="mt-4 flex items-center gap-2 text-sm text-stone-600">
                    <Check size={17} className="text-brand-600" aria-hidden="true" />
                    {preview
                      ? "Dados de exemplo somente nesta sessão."
                      : canManageChildren
                        ? "Os perfis desta conta são protegidos por controle de acesso no banco."
                        : "Consulta restrita aos pacientes vinculados à sua conta."}
                  </p>
                  <Link to={`${viewPaths.account}`} className="button-secondary mt-5 w-fit">
                    Abrir Meu perfil e conta
                  </Link>
                </section>
              ),
            }} />
          )}
          {!isChildMode && online && (
            <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5 text-xs text-stone-500">
              <span>Digo · Do meu jeito, eu digo.</span>
              <Link to="/creditos" className="inline-flex min-h-11 items-center font-semibold text-brand-700 underline underline-offset-4">
                Créditos dos pictogramas
              </Link>
            </footer>
          )}
          {isChildMode && childMode.fullscreenNotice && (
            <p role="status" className="sr-only">
              {childMode.fullscreenNotice}
            </p>
          )}
        </main>
      </div>
      <ChildModePinDialog state={childMode} />
    </div>
  );
}
