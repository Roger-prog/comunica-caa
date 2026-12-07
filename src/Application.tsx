import {Continuity} from "./offline/Continuity";
import { createContext, useContext, Suspense, useEffect } from "react";
import { LoaderCircle } from "lucide-react";
import { Login } from "./auth/Login";
import { Cadastro } from "./auth/Cadastro";
import { EsqueciSenha } from "./auth/EsqueciSenha";
import { RedefinirSenha } from "./auth/RedefinirSenha";
import { CompletarPerfil } from "./auth/CompletarPerfil";
import { AuthCallback } from "./auth/AuthCallback";
import { EmailConfirmation } from "./auth/EmailConfirmation";
import { LandingPage } from "./components/LandingPage";
import { AboutPage, CreditsPage, PrivacyPage } from "./components/PublicPages";
import {
  homeForRole,
  loginDestination,
  rolesForPath,
} from "./auth/authRouting";
import { useAuth } from "./auth/AuthProvider";
import { PrivateRoute } from "./auth/PrivateRoute";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useChildMode } from "./hooks/useChildMode";
type ChildModeState = ReturnType<typeof useChildMode>;
type WorkspaceComponent = React.ComponentType<React.ComponentProps<typeof import("./Workspace").default>>;
const WorkspaceContext = createContext<WorkspaceComponent | null>(null);
function Workspace(props: React.ComponentProps<WorkspaceComponent>) {
  const Component = useContext(WorkspaceContext)!;
  return <Component {...props} />;
}

export function Application({ workspace }: { workspace: WorkspaceComponent }) {
  const { user, session, isMock } = useAuth();
  return <WorkspaceContext.Provider value={workspace}><Suspense fallback={<SessionPending />}><Continuity><AppRoutes key={(isMock ? user?.id : session?.user.id) ?? "public"} /></Continuity></Suspense></WorkspaceContext.Provider>;
}

function SessionPending() {
  return (
    <div
      role="status"
      className="flex min-h-dvh items-center justify-center gap-3 text-brand-600"
    >
      <LoaderCircle className="animate-spin" size={24} aria-hidden="true" />
      Restaurando sua sessão…
    </div>
  );
}

function HomeRedirect() {
  const { user, loading, isRecovery } = useAuth();
  if (loading) return <SessionPending />;
  if (!user && !isRecovery) return <LandingPage />;
  return (
    <Navigate
      to={
        isRecovery
          ? "/redefinir-senha"
          : !user
            ? "/login"
            : !user.emailConfirmed
              ? "/confirmar-email"
              : homeForRole(user.role)
      }
      replace
    />
  );
}

function AppRoutes() {
  const { user, session,isRecovery } = useAuth();
  const childModeState = useChildMode(session?.access_token, !isRecovery && user?.role === "responsavel");
  const location = useLocation();
  const routeTo = useNavigate();
  const lockedPath = "/prancha";
  const childMode = childModeState;
  useEffect(() => {
    if (!childMode.checking && childMode.isChildMode && location.pathname !== lockedPath) {
      routeTo(lockedPath, { replace: true });
    }
  }, [childMode.checking, childMode.isChildMode, location.pathname, lockedPath, routeTo]);

  if (location.pathname!=="/redefinir-senha" && childMode.checking && !isRecovery && user?.role === "responsavel") return <SessionPending />;
  return (
    <Routes location={childMode.isChildMode ? lockedPath : location}>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/sobre" element={<AboutPage />} />
      <Route path="/privacidade" element={<PrivacyPage />} />
      <Route path="/creditos" element={<CreditsPage />} />
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/cadastro" element={<LoginRoute registering />} />
      <Route path="/esqueci-senha" element={<EsqueciSenha />} />
      <Route path="/redefinir-senha" element={<RedefinirSenha />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/confirmar-email" element={<EmailConfirmation />} />
      <Route path="/completar-perfil" element={<OnboardingRoute />} />
      <Route element={<PrivateRoute />}>
        <Route path="/inicio" element={<DashboardRoute childMode={childMode} />} />
        <Route path="/*" element={<DashboardRoute childMode={childMode} />} />
      </Route>
    </Routes>
  );
}

function LoginRoute({ registering = false }: { registering?: boolean }) {
  const { user, loading, isRecovery, isMock } = useAuth();
  const location = useLocation();
  const from: unknown = (location.state as { from?: unknown } | null)?.from;
  if (loading) return <SessionPending />;
  if (isRecovery) return <Navigate to="/redefinir-senha" replace />;
  if (user && !user.emailConfirmed)
    return <Navigate to="/confirmar-email" replace />;
  if (user)
    return <Navigate to={loginDestination(from, user.role, isMock)} replace />;
  if (registering) return <Cadastro />;
  return <Login />;
}

function OnboardingRoute() {
  const { user, loading, isRecovery } = useAuth();
  if (loading) return <SessionPending />;
  if (isRecovery) return <Navigate to="/redefinir-senha" replace />;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.emailConfirmed) return <Navigate to="/confirmar-email" replace />;
  if (user.role) return <Navigate to={homeForRole(user.role)} replace />;
  return <CompletarPerfil />;
}

function DashboardRoute({ childMode }: { childMode: ChildModeState }) {
  const { user } = useAuth();
  const location = useLocation();
  const allowed = rolesForPath(location.pathname);
  if (!allowed) return <Navigate to={homeForRole(user!.role)} replace />;
  return (
    <PrivateRoute allowedRoles={allowed}>
      <AuthenticatedWorkspace childMode={childMode} />
    </PrivateRoute>
  );
}

function AuthenticatedWorkspace({ childMode }: { childMode: ChildModeState }) {
  const { user, isMock } = useAuth();
  return (
    <Workspace
      key={`${user!.id}:${user!.role}`}
      preview={isMock}
      childMode={childMode}
    />
  );
}
