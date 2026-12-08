import { webcrypto } from "node:crypto";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { Session } from "@supabase/supabase-js";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import {
  AuthContext,
  type AuthContextValue,
  type AuthUser,
} from "./auth/AuthProvider";

const fixtures = vi.hoisted(() => ({
  workspace: vi.fn(),
  speech: {
    supported: true,
    voices: [],
    speaking: false,
    error: null,
    speak: vi.fn(),
    stop: vi.fn(),
    prefetch: vi.fn(() => () => {}),
    prepareSentence: vi.fn(() => () => {}),
  },
}));

vi.mock("./lib/supabase", () => ({ supabase: null, configurationError: null }));
vi.mock("./hooks/useSpeech", () => ({ useSpeech: () => fixtures.speech }));
vi.mock("./hooks/useWorkspace", () => ({
  useWorkspace: (...args: unknown[]) => fixtures.workspace(...args),
}));
vi.mock("./components/ProfessionalDashboard", () => ({
  ProfessionalDashboard: () => <h2>Pacientes vinculados</h2>,
}));

const person: AuthUser = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Pessoa de exemplo",
  email: "exemplo@example.com",
  role: "responsavel",
  emailConfirmed: true,
};

function auth(user: AuthUser = person): AuthContextValue {
  const session = {
    access_token: "fixture-token",
    refresh_token: "fixture-refresh",
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: user.id,
      email: user.email,
      aud: "authenticated",
      created_at: "2026-01-01T00:00:00Z",
      app_metadata: {},
      user_metadata: { role: "admin" },
    },
  } satisfies Session;
  return {
    user,
    session,
    isMock: false,
    loading: false,
    error: null,
    isRecovery: false,
    signIn: vi.fn(async () => {}),
    signUp: vi.fn(async () => "confirmation-required" as const),
    signOut: vi.fn(async () => {}),
    retrySession: vi.fn(async () => {}),
    signInWithGoogle: vi.fn(async () => {}),
    resetPassword: vi.fn(async () => {}),
    updatePassword: vi.fn(async () => {}),
    completeProfile: vi.fn(async () => {}),
  };
}

function routed(context: AuthContextValue, pathname: string) {
  return (
    <AuthContext.Provider value={context}>
      <MemoryRouter initialEntries={[pathname]}>
        <App />
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto as unknown as Crypto);
vi.stubGlobal("fetch",async (_url:string,init:RequestInit)=>{
 const {action,password}=JSON.parse(String(init.body));
 if(action==="exit"&&password!=="segredo-4826")return Response.json({error:"password"},{status:400});
 return Response.json({configured:action!=="status",locked:action==="setup"||action==="enter"});
});
  window.dispatchEvent(new Event("comunica:forget"));localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  fixtures.workspace.mockReturnValue({
    profile: null,
    children: [],
    selectedId: "",
    selectedChild: null,
    events: [],
    loading: false,
    historyLoading: false,
    error: null,
    saveError: null,
    pendingWrites: 0,
    setSelectedId: vi.fn(),
    addChild: vi.fn(),
    record: vi.fn(),
    reload: vi.fn(),
    dismissSaveError: vi.fn(),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("App: real account roles and authentication routes", () => {
  it.each(["changed-role", "failed-profile"])(
    "does not let the child lock override %s",
    async (scenario) => {
      const initial = auth();
      const { rerender } = render(routed(initial, "/prancha"));
      fireEvent.click(
        await screen.findByRole("button", { name: "Iniciar modo comunicação" }),
      );
      fireEvent.change(screen.getByLabelText("Nova senha"), {
        target: { value: "segredo-4826" },
      });
      fireEvent.change(screen.getByLabelText("Confirmar senha"), {
        target: { value: "segredo-4826" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Salvar e entrar" }),
      );
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
      expect(
        screen.getByRole("button", { name: "Sair do modo comunicação" }),
      ).toBeInTheDocument();
      rerender(
        routed(
          {
            ...initial,
            user:
              scenario === "changed-role"
                ? { ...person, role: "fonoaudiologo" }
                : null,
          },
          "/prancha",
        ),
      );
      expect(
        await screen.findByRole("heading", {
          name:
            scenario === "changed-role"
              ? "Pacientes vinculados"
              : "Entrar no Digo",
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Sair do modo comunicação" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Falar Água" }),
      ).not.toBeInTheDocument();
    },
  );
  it.each(["/prancha", "/historico", "/evolucao"])(
    "keeps professionals out of %s and does not load a guardian workspace",
    async (pathname) => {
      render(routed(auth({ ...person, role: "fonoaudiologo" }), pathname));
      expect(
        await screen.findByRole("heading", { name: "Pacientes vinculados" }),
      ).toBeInTheDocument();
      const navigation = within(
        screen.getByRole("navigation", { name: "Navegação principal" }),
      );
      expect(
        navigation.queryByRole("button", { name: "Prancha" }),
      ).not.toBeInTheDocument();
      expect(
        navigation.queryByRole("button", { name: "Histórico" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("combobox", { name: "Perfil da criança" }),
      ).not.toBeInTheDocument();
      expect(fixtures.workspace).toHaveBeenLastCalledWith(null, false, false);
    },
  );

  it("returns guardians to the board when they enter the professional URL", async () => {
    render(routed(auth(), "/profissional"));
    expect(
      await screen.findByRole("heading", { name: "Olá, Pessoa!" }),
    ).toBeInTheDocument();
    const navigation = within(
      screen.getByRole("navigation", { name: "Navegação principal" }),
    );
    expect(
      navigation.queryByRole("button", { name: "Profissional" }),
    ).not.toBeInTheDocument();
    expect(fixtures.workspace).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: person.id }),
      false,
      true,
    );
  });

  it("opens the Digo home for guardians and keeps the professional start route unchanged", async () => {
    render(routed(auth(), "/inicio"));
    expect(await screen.findByRole("heading", { name: "Olá, Pessoa!" })).toBeInTheDocument();
    const home = screen.getByRole("region", { name: "Olá, Pessoa!" });
    expect(home).toHaveTextContent("Do seu jeito, no seu ritmo.");
    expect(within(home).getByRole("button", { name: "Abrir comunicação" })).toBeInTheDocument();
    expect(within(home).getByRole("button", { name: /Frases rápidas/ })).toBeInTheDocument();
    expect(within(home).getByRole("button", { name: /Meus favoritos/ })).toBeInTheDocument();
  });

  it("offers account roles, professional category, deletion and safe guardian guidance in the professional area", async () => {
    render(routed(auth({ ...person, role: "fonoaudiologo" }), "/profissional"));
    expect(await screen.findByRole("heading", { name: "Pacientes vinculados" })).toBeInTheDocument();
    const accountLink = screen.getByRole("link", { name: "Meu perfil e conta" });
    expect(accountLink).toHaveAttribute("href", "/meu-perfil");
    fireEvent.click(accountLink);
    expect(screen.getByRole("heading", { name: "Gerenciar meu perfil" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Meu perfil e conta" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Excluir minha conta" })).toBeInTheDocument();
    expect(screen.getByText(/Uma criança pode ter um responsável titular e vários corresponsáveis/)).toBeInTheDocument();
    expect(screen.getByText(/Os convites são gerados exclusivamente por um responsável autorizado/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Pacientes vinculados" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Acompanhamento de pacientes" }));
    expect(await screen.findByRole("heading", { name: "Pacientes vinculados" })).toBeInTheDocument();
  });

  it("shows a summary in Ajustes and links to the centralized professional account", () => {
    render(routed(auth({ ...person, role: "fonoaudiologo" }), "/ajustes"));
    expect(
      screen.getByRole("heading", { name: "Conta profissional" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Adicionar perfil" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Acompanhamento profissional" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Visual da prancha" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir minha conta" })).not.toBeInTheDocument();
    const profileLink = screen.getByRole("link", { name: "Abrir Meu perfil e conta" });
    expect(profileLink).toHaveAttribute("href", "/meu-perfil");
    fireEvent.click(profileLink);
    expect(screen.getByRole("button", { name: "Excluir minha conta" })).toBeInTheDocument();
  });

  it("opens the same account page for a guardian and does not show patient or professional navigation", async () => {
    render(routed(auth(), "/ajustes"));
    fireEvent.click(await screen.findByRole("tab", { name: "Minha conta" }));
    expect(screen.getByRole("button", { name: "Adicionar perfil de criança" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir minha conta" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Abrir Meu perfil e conta" }));
    expect(screen.getByRole("heading", { name: "Meu perfil e conta" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir minha conta" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Áreas do profissional" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Perfil da criança" })).not.toBeInTheDocument();
  });

  it("requires first-access profile completion even if Auth metadata claims admin", () => {
    render(routed(auth({ ...person, role: null }), "/prancha"));
    expect(
      screen.getByRole("heading", { name: "Complete seu perfil" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: /Responsável/ }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("radio", { name: /^Profissional/ }),
    ).not.toBeChecked();
    expect(fixtures.workspace).not.toHaveBeenCalled();
  });

  it("blocks both dashboard roles until email is confirmed", () => {
    render(
      routed(
        auth({ ...person, role: "fonoaudiologo", emailConfirmed: false }),
        "/profissional",
      ),
    );
    expect(
      screen.getByRole("heading", { name: "Confirme seu e-mail" }),
    ).toBeInTheDocument();
    expect(fixtures.workspace).not.toHaveBeenCalled();
  });

  it("does not honor a return URL that belongs to the other role", async () => {
    render(
      <AuthContext.Provider value={auth({ ...person, role: "fonoaudiologo" })}>
        <MemoryRouter
          initialEntries={[{ pathname: "/login", state: { from: "/prancha" } }]}
        >
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(
      await screen.findByRole("heading", { name: "Pacientes vinculados" }),
    ).toBeInTheDocument();
  });

  it("keeps reset success visible through USER_UPDATED profile loading", async () => {
    let finishUpdate!: () => void;
    const initial = {
      ...auth(),
      isRecovery: true,
      updatePassword: vi.fn(
        () =>
          new Promise<void>((resolve) => {
            finishUpdate = resolve;
          }),
      ),
    };
    const { rerender } = render(routed(initial, "/redefinir-senha"));
    fireEvent.change(screen.getByLabelText("Nova senha", { exact: true }), {
      target: { value: "ficticia-senha-123" },
    });
    fireEvent.change(screen.getByLabelText("Confirmar nova senha"), {
      target: { value: "ficticia-senha-123" },
    });
    fireEvent.submit(
      screen.getByLabelText("Nova senha", { exact: true }).closest("form")!,
    );
    rerender(
      routed(
        { ...initial, user: null, loading: true, isRecovery: false },
        "/redefinir-senha",
      ),
    );
    await act(async () => {
      finishUpdate();
    });
    rerender(
      routed(
        { ...initial, loading: false, isRecovery: false },
        "/redefinir-senha",
      ),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Senha atualizada");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sair e entrar novamente" }),
    ).toBeInTheDocument();
  });
});
