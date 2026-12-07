import { supabase } from "./supabase";

const COOLDOWN_MS = 60_000;
const BUSY_COOLDOWN_MS = 15_000;
let unavailableUntil = 0;

/** Sends only the text and the voice name. Any failure lets the board use an on-device voice. */
export async function requestOnlineVoice(text: string, voice: string, signal: AbortSignal): Promise<Response> {
  // After a failure, answer at once for a while: communication must not wait on every tap.
  if (!supabase || !navigator.onLine || Date.now() < unavailableUntil) throw new Error("online_voice_unavailable");
  let cooldown = COOLDOWN_MS;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("online_voice_session");
    const response = await fetch("/api/voice", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
        Authorization: `Bearer ${data.session.access_token}`,
      },
      body: JSON.stringify({ text, voice }),
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (response.status === 429) cooldown = BUSY_COOLDOWN_MS;
    if (!response.ok) throw new Error("online_voice_unavailable");
    return response;
  } catch (error) {
    // A new selection cancels the previous request; only a timeout counts as a failure.
    if (!signal.aborted || (signal.reason instanceof Error && signal.reason.message === "audio_timeout"))
      unavailableUntil = Date.now() + cooldown;
    throw error;
  }
}
