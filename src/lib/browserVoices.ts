import type { SpeechVoice } from "./speechEngine";

const LOCAL_PREFIX = "browser-local-pt-BR:";
const ONLINE_PREFIX = "browser-online-pt-BR:";

/** Consent is bound to a specific voice, never to every browser voice. */
export function browserVoiceURI(voice: SpeechVoice): string {
  return (voice.localService === true ? LOCAL_PREFIX : ONLINE_PREFIX) + encodeURIComponent(voice.voiceURI);
}

export function parseBrowserVoiceURI(value?: string): { voiceURI: string; allowOnline: boolean } | null {
  if (typeof value !== "string" || !value || value.length > 2048) return null;
  const prefix = value.startsWith(LOCAL_PREFIX) ? LOCAL_PREFIX : value.startsWith(ONLINE_PREFIX) ? ONLINE_PREFIX : null;
  if (!prefix) return null;
  try {
    const voiceURI = decodeURIComponent(value.slice(prefix.length));
    return voiceURI && !/[\u0000-\u001f\u007f]/u.test(voiceURI)
      ? { voiceURI, allowOnline: prefix === ONLINE_PREFIX } : null;
  } catch { return null; }
}

export function compareBrowserVoices(a: SpeechVoice, b: SpeechVoice): number {
  const natural = (voice: SpeechVoice) => /natural|neural/i.test(voice.name);
  return Number(natural(b)) - Number(natural(a)) || a.name.localeCompare(b.name, "pt-BR") || a.voiceURI.localeCompare(b.voiceURI);
}
