import { expect, it } from "vitest";
import { browserVoiceURI, parseBrowserVoiceURI } from "./browserVoices";
import { normalizeBoardSettings } from "./patientBoardModel";

it("vincula a autorização online à voz específica, preservando caracteres do fabricante", () => {
  const voice = { voiceURI: "Fabricante: voz pt-BR / Natural", name: "Natural", lang: "pt-BR", localService: false };
  const stored = browserVoiceURI(voice);
  expect(parseBrowserVoiceURI(stored)).toEqual({ voiceURI: voice.voiceURI, allowOnline: true });
  expect(normalizeBoardSettings({ voiceURI: stored }).voiceURI).toBe(stored);
  expect(parseBrowserVoiceURI(browserVoiceURI({ ...voice, localService: true }))).toEqual({ voiceURI: voice.voiceURI, allowOnline: false });
});

it.each([undefined, "", "fabricante-natural", "browser-online-pt-BR:", "browser-online-pt-BR:%ZZ",
  "browser-online-pt-BR:%0A", "browser-online-pt-BR:" + "a".repeat(2048)])("rejeita seleção inválida %s", value => {
  expect(parseBrowserVoiceURI(value)).toBeNull();
  expect(normalizeBoardSettings({ voiceURI: value }).voiceURI).toBe("");
});
