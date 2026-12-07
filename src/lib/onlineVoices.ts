/** Shared by the board and by api/voice.ts. Keep it free of browser and server imports. */
export const ONLINE_VOICES = [
  { voiceURI: "online:pt-BR-FranciscaNeural", azure: "pt-BR-FranciscaNeural", name: "Francisca (feminina)" },
  { voiceURI: "online:pt-BR-ThalitaNeural", azure: "pt-BR-ThalitaNeural", name: "Thalita (feminina)" },
  { voiceURI: "online:pt-BR-AntonioNeural", azure: "pt-BR-AntonioNeural", name: "Antônio (masculina)" },
] as const;

/** Used by profiles that have no saved voice. */
export const DEFAULT_BOARD_VOICE = ONLINE_VOICES[0].voiceURI;

export const ONLINE_TEXT_LIMIT = 400;

export const isOnlineVoice = (voiceURI?: string) => ONLINE_VOICES.some((voice) => voice.voiceURI === voiceURI);
