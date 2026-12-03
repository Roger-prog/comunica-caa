import { describe, expect, it } from "vitest";
import { DEFAULT_BOARD_SETTINGS, normalizeBoardSettings } from "./patientBoardModel";
import { DEFAULT_LOCAL_NEURAL_VOICE, isLocalNeuralVoice, LOCAL_NEURAL_VOICES, migrateLocalNeuralVoice } from "./localNeuralVoices";

describe("vozes neurais pt-BR", () => {
  it("usa 0,9× apenas como padrão e preserva a velocidade salva por prancha", () => {
    expect(DEFAULT_BOARD_SETTINGS.rate).toBe(0.9);
    expect(normalizeBoardSettings({}).rate).toBe(0.9);
    expect(normalizeBoardSettings({ rate: Number.NaN }).rate).toBe(0.9);
    for (const rate of [0.5, 0.7, 1, 1.5]) expect(normalizeBoardSettings({ rate }).rate).toBe(rate);
  });
  it("oferece apenas os modelos medium confirmados na revisão pinada", () => {
    expect(LOCAL_NEURAL_VOICES.map(voice => voice.voiceURI)).toEqual([
      "pt_BR-faber-medium", "pt_BR-cadu-medium", "pt_BR-jeff-medium",
    ]);
    expect(isLocalNeuralVoice("pt_BR-edresson-low")).toBe(false);
    expect(migrateLocalNeuralVoice("pt_BR-edresson-low")).toBe(DEFAULT_LOCAL_NEURAL_VOICE);
  });

  it("migra somente a voz antiga sem modificar os dados salvos", () => {
    const saved = { ...DEFAULT_BOARD_SETTINGS, voiceURI: "pt_BR-edresson-low", rate: 0.7,
      favorites: ["agua"], homeSymbols: ["sim"], quickPhrases: [{ id: "ajuda", label: "Ajuda", text: "Preciso de ajuda" }] };
    expect(normalizeBoardSettings(saved)).toEqual({ ...saved, voiceURI: DEFAULT_LOCAL_NEURAL_VOICE });
    expect(saved.voiceURI).toBe("pt_BR-edresson-low");
  });
});
