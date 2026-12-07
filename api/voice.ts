import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import catalog from "../src/data/board-catalog.generated.json" with { type: "json" };
import { ONLINE_TEXT_LIMIT, ONLINE_VOICES } from "../src/lib/onlineVoices.ts";
import { isSupabasePublicKey, supabaseTokenRole } from "../src/lib/supabaseKeys.ts";

const MAX_INPUT_BYTES = 4096;
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const SESSION_TTL_MS = 5 * 60_000;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const MAX_TRACKED = 1000;
const HEADERS = { "Cache-Control": "private, no-store", "CDN-Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

// Best effort, per server instance. The free Azure plan remains the hard limit.
const sessions = new Map<string, { user: string; expires: number }>();
const usage = new Map<string, { started: number; hits: number }>();

// The free plan accepts 20 requests per minute for the whole site. Reuse the audio of
// the public vocabulary only: personal words and sentences are never kept.
const publicWords = new Set(catalog.map((item) => item.speechText));
const clips = new Map<string, ArrayBuffer>();

const audioResponse = (bytes: ArrayBuffer) => new Response(bytes, {
  headers: { ...HEADERS, "Content-Type": "audio/mpeg", "Content-Length": String(bytes.byteLength) },
});
const failure = (status: number) => Response.json({ status: "unavailable" }, { status, headers: HEADERS });

function remember<T>(map: Map<string, T>, key: string, value: T) {
  map.delete(key);
  if (map.size >= MAX_TRACKED) map.delete(map.keys().next().value!);
  map.set(key, value);
}

function withinLimit(user: string) {
  const now = Date.now();
  const previous = usage.get(user);
  const entry = previous && now - previous.started < WINDOW_MS ? previous : { started: now, hits: 0 };
  entry.hits++;
  remember(usage, user, entry);
  return entry.hits <= MAX_PER_WINDOW;
}

async function authenticate(authorization: string, env: NodeJS.ProcessEnv) {
  const id = createHash("sha256").update(authorization).digest("hex");
  const known = sessions.get(id);
  if (known && known.expires > Date.now()) return known.user;
  const apikey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim();
  const url = new URL(env.VITE_SUPABASE_URL?.trim() ?? "");
  if (!apikey || !isSupabasePublicKey(apikey) || url.protocol !== "https:") throw new Error("configuration");
  const response = await fetch(new URL("/auth/v1/user", url), {
    headers: { apikey, Authorization: authorization },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("auth");
  const user = await response.json();
  if (typeof user?.id !== "string" || user.is_anonymous || !user.email_confirmed_at) return null;
  remember(sessions, id, { user: user.id, expires: Date.now() + SESSION_TTL_MS });
  return user.id as string;
}

const escapeXml = (text: string) => text
  // XML 1.0 does not allow control characters, not even when escaped.
  .replace(/[^\P{C}‍]/gu, " ")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Receives only the text to be spoken. Sentences are neither stored nor logged here. */
export async function voiceResponse(request: Request, env: NodeJS.ProcessEnv = process.env): Promise<Response> {
  if (request.method !== "POST") return failure(405);
  const authorization = request.headers.get("authorization") ?? "";
  if (!/^Bearer [A-Za-z0-9_.-]{20,5000}$/.test(authorization) ||
      supabaseTokenRole(authorization.slice(7)) !== "authenticated") return failure(401);
  const key = env.AZURE_SPEECH_KEY?.trim();
  const region = env.AZURE_SPEECH_REGION?.trim().toLowerCase();
  if (!key || !region || !/^[a-z0-9]{3,40}$/.test(region)) return failure(503);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" ||
      !(Number(request.headers.get("content-length")) <= MAX_INPUT_BYTES)) return failure(400);

  let text: string;
  let voice: string;
  try {
    const raw = await request.text();
    if (raw.length > MAX_INPUT_BYTES) return failure(400);
    const input = JSON.parse(raw);
    const selected = ONLINE_VOICES.find((item) => item.voiceURI === input?.voice);
    if (!selected || typeof input.text !== "string" || !input.text.trim() ||
        input.text.length > ONLINE_TEXT_LIMIT) return failure(400);
    text = input.text.trim();
    voice = selected.azure;
  } catch {
    return failure(400);
  }

  try {
    const user = await authenticate(authorization, env);
    if (!user) return failure(401);
    const clip = voice + "/" + text;
    const ready = clips.get(clip);
    if (ready) return audioResponse(ready);
    if (!withinLimit(user)) return failure(429);
    const audio = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "aac-board",
      },
      body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="pt-BR"><voice name="${voice}">${escapeXml(text)}</voice></speak>`,
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(7000),
    });
    if (!audio.ok) {
      await audio.body?.cancel();
      return failure(audio.status === 429 ? 429 : 502);
    }
    const bytes = await audio.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > MAX_AUDIO_BYTES) return failure(502);
    if (publicWords.has(text)) remember(clips, clip, bytes);
    return audioResponse(bytes);
  } catch {
    return failure(502);
  }
}

/** Adapter for the local Vite server. */
export async function handleVoice(req: IncomingMessage, res: ServerResponse, env: NodeJS.ProcessEnv = process.env) {
  const headers = new Headers();
  for (const name of ["authorization", "content-type", "content-length"]) {
    const value = req.headers[name];
    if (typeof value === "string") headers.set(name, value);
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const response = await voiceResponse(new Request("http://localhost/api/voice", {
    method: req.method, headers,
    ...(hasBody ? { body: Readable.toWeb(req), duplex: "half" } : {}),
  } as RequestInit), env);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

export default { fetch: (request: Request) => voiceResponse(request) };
