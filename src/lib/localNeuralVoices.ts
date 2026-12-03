export const LOCAL_NEURAL_VOICES = [
  { voiceURI: "pt_BR-faber-medium", name: "Faber", lang: "pt-BR" },
  { voiceURI: "pt_BR-cadu-medium", name: "Cadu", lang: "pt-BR" },
  { voiceURI: "pt_BR-jeff-medium", name: "Jeff", lang: "pt-BR" },
] as const;

export type LocalNeuralVoice = typeof LOCAL_NEURAL_VOICES[number]["voiceURI"];
export const DEFAULT_LOCAL_NEURAL_VOICE: LocalNeuralVoice = LOCAL_NEURAL_VOICES[0].voiceURI;

/** Read-time migration: keep all saved board data and replace only the retired voice. */
export function migrateLocalNeuralVoice(voiceURI: unknown): string {
  return voiceURI === "pt_BR-edresson-low" ? DEFAULT_LOCAL_NEURAL_VOICE : typeof voiceURI === "string" ? voiceURI : "";
}

export function isLocalNeuralVoice(voiceURI?: string): voiceURI is LocalNeuralVoice {
  return LOCAL_NEURAL_VOICES.some((voice) => voice.voiceURI === voiceURI);
}
