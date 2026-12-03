import { webcrypto } from "node:crypto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
import { AuthProvider } from "./auth/AuthProvider";
import type { SpeechCallbacks } from "./lib/speechEngine";

const audio = vi.hoisted(() => ({ cancellationFails: false }));

vi.mock("./lib/supabase", () => ({ supabase: null, configurationError: null }));
vi.mock("./lib/edgeSpeechEngine", () => ({
  createEdgeSpeechEngine: () => ({
    supported: true,
    getVoices: () => [],
    subscribeVoices: () => () => {},
    speak: (_text: string, _options: unknown, callbacks: SpeechCallbacks) => callbacks.onStart?.(),
    cancel: () => { if (audio.cancellationFails) throw new Error("browser_audio_cancel_failed"); },
  }),
}));

beforeEach(() => {
  audio.cancellationFails = false;
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal("crypto", webcrypto as unknown as Crypto);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("mantém Ops e o fluxo de PIN funcionando quando a interrupção de áudio do navegador falha", async () => {
  render(<AuthProvider><MemoryRouter initialEntries={["/demonstracao/prancha"]}><App /></MemoryRouter></AuthProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Responder sim" }));
  fireEvent.click(screen.getByRole("button", { name: "Responder não" }));
  audio.cancellationFails = true;
  fireEvent.click(screen.getByRole("button", { name: "Ops, remover último" }));
  const sentence = () => within(screen.getByRole("group", { name: "Símbolos da frase" }));
  expect(sentence().getByText("Sim")).toBeInTheDocument();
  expect(sentence().queryByText("Não")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Iniciar modo comunicação" }));
  fireEvent.change(screen.getByLabelText("Novo PIN"), { target: { value: "2468" } });
  fireEvent.change(screen.getByLabelText("Confirmar PIN"), { target: { value: "2468" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar PIN e iniciar" }));
  await screen.findByRole("button", { name: "Sair do modo comunicação" });
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  expect(sentence().getByText("Sim")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Sair do modo comunicação" }));
  fireEvent.change(screen.getByLabelText("PIN de saída"), { target: { value: "9999" } });
  fireEvent.click(screen.getByRole("button", { name: "Desbloquear" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("PIN incorreto");
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("PIN de saída"), { target: { value: "2468" } });
  fireEvent.click(screen.getByRole("button", { name: "Desbloquear" }));
  await waitFor(() => expect(screen.getByRole("navigation", { name: "Navegação principal" })).toBeInTheDocument());
  expect(sentence().getByText("Sim")).toBeInTheDocument();
});
