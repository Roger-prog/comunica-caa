import { webcrypto } from "node:crypto";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import {AuthContext,type AuthContextValue,type AuthUser} from "./auth/AuthProvider";
import type {Session} from "@supabase/supabase-js";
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


function AuthProvider({children}:{children:React.ReactNode}){return <AuthContext.Provider value={auth()}>{children}</AuthContext.Provider>}
vi.mock("./hooks/useWorkspace",()=>({useWorkspace:()=>({record:vi.fn(),recordMessage:vi.fn(),children:[],selectedId:"",events:[],loading:false,pendingWrites:0})}));
import { MemoryRouter, useNavigate } from "react-router-dom";

const speech = vi.hoisted(() => ({
  speak: vi.fn(),
  stop: vi.fn(),
  prefetch: vi.fn(() => () => {}),
  prepareSentence: vi.fn(() => () => {}),
}));

vi.mock("./lib/supabase", () => ({
  supabase: null,
  configurationError: "Conexão não configurada para este teste local.",
}));

vi.mock("./hooks/useSpeech", () => ({
  useSpeech: () => ({
    supported: true,
    voices: [],
    speaking: false,
    error: null,
    speak: speech.speak,
    stop: speech.stop,
    prefetch: speech.prefetch,
    prepareSentence: speech.prepareSentence,
  }),
}));

describe("App: PIN e interface do modo comunicação", () => {
  let originalRequest: PropertyDescriptor | undefined;
  let originalExit: PropertyDescriptor | undefined;
  let originalElement: PropertyDescriptor | undefined;
  let fullscreenElement: Element | null;
  let requestFullscreen: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubGlobal("crypto", webcrypto as unknown as Crypto);
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
vi.stubGlobal("fetch",async (_url:string,init:RequestInit)=>{
 const {action,password}=JSON.parse(String(init.body));
 if(action==="exit"&&password!=="segredo-4826")return Response.json({error:"password"},{status:400});
 return Response.json({configured:action!=="status",locked:action==="setup"||action==="enter"});
});
    window.dispatchEvent(new Event("comunica:forget"));localStorage.clear();
    sessionStorage.clear();
    speech.speak.mockClear();
    speech.stop.mockClear();
    fullscreenElement = null;
    originalRequest = Object.getOwnPropertyDescriptor(
      document.documentElement,
      "requestFullscreen",
    );
    originalExit = Object.getOwnPropertyDescriptor(document, "exitFullscreen");
    originalElement = Object.getOwnPropertyDescriptor(
      document,
      "fullscreenElement",
    );
    requestFullscreen = vi.fn(() => {
      fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event("fullscreenchange"));
      return Promise.resolve();
    });
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: requestFullscreen,
    });
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => fullscreenElement,
    });
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: vi.fn(() => {
        fullscreenElement = null;
        document.dispatchEvent(new Event("fullscreenchange"));
        return Promise.resolve();
      }),
    });
  });

  afterEach(() => {
    for (const [target, key, descriptor] of [
      [document.documentElement, "requestFullscreen", originalRequest],
      [document, "exitFullscreen", originalExit],
      [document, "fullscreenElement", originalElement],
    ] as const) {
      if (descriptor) Object.defineProperty(target, key, descriptor);
      else Reflect.deleteProperty(target, key);
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("preserva a frase, remove a navegação e só restaura os controles com o PIN correto", async () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/prancha"]}>
          <App />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(
      await screen.findByRole("navigation", { name: "Navegação principal" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Perfil da criança" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("searchbox", { name: "Buscar símbolo" }),
    ).toBeInTheDocument();
    expect(document.querySelector("footer")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Falar Sim" }));
    expect(speech.speak).toHaveBeenCalledWith("Sim", {
      voiceURI: "online:pt-BR-FranciscaNeural",
      rate: 1,
      offlineOnly: true,
    });
    const sentence = () =>
      screen.getByRole("region", { name: "O que vamos comunicar?" });
    expect(
      within(sentence()).getByText("Sim", { selector: ".kid-slot-label" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Iniciar modo comunicação" }),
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

    expect(requestFullscreen).toHaveBeenCalledOnce();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "Perfil da criança" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("searchbox", { name: "Buscar símbolo" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Filtrar símbolos por categoria"),
    ).not.toBeInTheDocument();
    expect(document.querySelector("footer")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Falar / })).toHaveLength(44);
    expect(
      within(sentence()).getByText("Sim", { selector: ".kid-slot-label" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Sair do modo comunicação",
      }),
    );
    fireEvent.change(screen.getByLabelText("Senha do Modo Comunicação"), {
      target: { value: "8642" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(await screen.findByText("Senha incorreta.")).toBeVisible();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Falar / })).toHaveLength(44);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Sair do modo comunicação",
      }),
    );
    fireEvent.change(screen.getByLabelText("Senha do Modo Comunicação"), {
      target: { value: "segredo-4826" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    await waitFor(() =>
      expect(
        screen.getByRole("navigation", { name: "Navegação principal" }),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Perfil da criança" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("searchbox", { name: "Buscar símbolo" }),
    ).toBeInTheDocument();
    expect(document.querySelector("footer")).toBeInTheDocument();
    expect(
      within(sentence()).getByText("Sim", { selector: ".kid-slot-label" }),
    ).toBeInTheDocument();
  });

  it("mantém o bloqueio e a frase ao voltar pelo histórico até a rota de login", async () => {
    function HistoryControls() {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => navigate(-1)}>
          Histórico: voltar
        </button>
      );
    }

    render(
      <AuthProvider>
        <MemoryRouter
          initialEntries={["/login", "/", "/prancha"]}
        >
          <App />
          <HistoryControls />
        </MemoryRouter>
      </AuthProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Falar Sim" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Iniciar modo comunicação" }),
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

    // Back must preserve the mounted lock even when history reaches /login.
    for (let step = 0; step < 2; step++) {
      fireEvent.click(
        screen.getByRole("button", { name: "Histórico: voltar" }),
      );
      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: "Sair do modo comunicação" }),
        ).toBeInTheDocument();
        expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
        expect(
          within(
            screen.getByRole("region", { name: "O que vamos comunicar?" }),
          ).getByText("Sim", { selector: ".kid-slot-label" }),
        ).toBeInTheDocument();
      });
    }

    fireEvent.click(
      screen.getByRole("button", { name: "Sair do modo comunicação" }),
    );
    fireEvent.change(screen.getByLabelText("Senha do Modo Comunicação"), {
      target: { value: "8642" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(await screen.findByText("Senha incorreta.")).toBeVisible();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Senha do Modo Comunicação"), {
      target: { value: "segredo-4826" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    await waitFor(() =>
      expect(
        screen.getByRole("navigation", { name: "Navegação principal" }),
      ).toBeInTheDocument(),
    );
    expect(
      within(
        screen.getByRole("region", { name: "O que vamos comunicar?" }),
      ).getByText("Sim", { selector: ".kid-slot-label" }),
    ).toBeInTheDocument();
  });
});
