import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { normalizeBoardSettings } from "../lib/patientBoardModel";
import { useSpeech } from "./useSpeech";

const providers = vi.hoisted(() => ({ online: vi.fn(), local: vi.fn() }));
vi.mock("../lib/onlineVoiceProvider", () => ({ requestOnlineVoice: providers.online }));
vi.mock("../lib/localNeuralProvider", () => ({ synthesizeLocalNeural: providers.local }));

const options = { voiceURI: "online:pt-BR-FranciscaNeural", rate: 1.2, offlineOnly: true };
let audios: { playbackRate: number; onended: (() => void) | null }[];
let spoken: string[];

function stubDevice(voices: object[]) {
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  vi.stubGlobal("speechSynthesis", Object.assign(new EventTarget(), {
    getVoices: () => voices, cancel: vi.fn(), speak: (item: { text: string }) => { spoken.push(item.text); },
  }));
}

beforeEach(() => {
  audios = [];
  spoken = [];
  providers.online.mockReset();
  providers.local.mockReset().mockResolvedValue(new Blob(["wav"], { type: "audio/wav" }));
  vi.stubGlobal("Audio", class {
    playbackRate = 1;
    onended = null;
    play = async () => {};
    pause() {}
    load() {}
    removeAttribute() {}
    constructor() { audios.push(this); }
  });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  stubDevice([{ voiceURI: "br", lang: "pt-BR", name: "Português", localService: true, default: true }]);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("lê a frase inteira com a voz online e reaproveita o áudio em outra velocidade", async () => {
  providers.online.mockImplementation(async () => new Response("mp3", { headers: { "Content-Type": "audio/mpeg" } }));
  const onStart = vi.fn();
  const { result } = renderHook(() => useSpeech());
  act(() => result.current.speak("Eu quero água", { ...options, segments: ["Eu", "quero", "água"], onStart }));
  await waitFor(() => expect(onStart).toHaveBeenCalledTimes(1));
  expect(providers.online.mock.calls[0].slice(0, 2)).toEqual(["Eu quero água", options.voiceURI]);
  expect(audios[0].playbackRate).toBe(1.2);
  act(() => result.current.speak("Eu quero água", { ...options, rate: 0.8 }));
  await waitFor(() => expect(audios[1]?.playbackRate).toBe(0.8));
  expect(providers.online).toHaveBeenCalledTimes(1);
  expect(spoken).toEqual([]);
});

it("usa a voz do dispositivo quando o serviço online falha", async () => {
  providers.online.mockRejectedValue(new Error("online_voice_unavailable"));
  const { result } = renderHook(() => useSpeech());
  act(() => result.current.speak("Preciso de ajuda", options));
  await waitFor(() => expect(spoken).toEqual(["Preciso de ajuda"]));
  expect(result.current.error).toBeNull();
  expect(result.current.notice).toMatch(/voz online não está disponível/);
});

it("usa a voz neural local quando também não há voz no dispositivo", async () => {
  stubDevice([]);
  providers.online.mockRejectedValue(new Error("online_voice_unavailable"));
  const { result } = renderHook(() => useSpeech());
  act(() => result.current.speak("Preciso de ajuda", options));
  await waitFor(() => expect(providers.local).toHaveBeenCalled());
  expect(providers.local.mock.calls[0].slice(0, 2)).toEqual(["Preciso de ajuda", "pt_BR-faber-medium"]);
});

it("não envia texto à internet quando outra voz está selecionada", async () => {
  const { result } = renderHook(() => useSpeech());
  act(() => result.current.speak("Oi", { offlineOnly: true }));
  act(() => result.current.speak("Oi", { voiceURI: "pt_BR-faber-medium", offlineOnly: true }));
  await waitFor(() => expect(providers.local).toHaveBeenCalled());
  expect(providers.online).not.toHaveBeenCalled();
});

it("usa a gravação incluída da mesma voz sem enviar a palavra à internet", async () => {
  const onStart = vi.fn();
  const { result } = renderHook(() => useSpeech());
  act(() => result.current.speak("Água", { ...options, onStart }));
  await waitFor(() => expect(onStart).toHaveBeenCalledTimes(1));
  expect(providers.online).not.toHaveBeenCalled();
  expect(audios[0].playbackRate).toBe(1.2);
});

it("usa Francisca nos perfis sem voz salva e preserva as outras escolhas", () => {
  expect(normalizeBoardSettings({}).voiceURI).toBe("online:pt-BR-FranciscaNeural");
  expect(normalizeBoardSettings({ voiceURI: "" }).voiceURI).toBe("online:pt-BR-FranciscaNeural");
  expect(normalizeBoardSettings({ voiceURI: "pt_BR-faber-medium" }).voiceURI).toBe("pt_BR-faber-medium");
});
