import type {
  SpeechCallbacks,
  SpeechEngine,
  SpeechFailure,
  SpeechOptions,
  SpeechVoice,
} from "./speechEngine";
import { getBundledSpeechAudio } from "../data/bundledSpeech";
import { createLocalPhraseCache } from "./localPhrasePlayer";
import { synthesizeLocalNeural } from "./localNeuralProvider";
import { DEFAULT_LOCAL_NEURAL_VOICE, isLocalNeuralVoice, LOCAL_NEURAL_VOICES } from "./localNeuralVoices";
import { requestOnlineVoice } from "./onlineVoiceProvider";
import { isOnlineVoice } from "./onlineVoices";
import { MAX_SENTENCE_SYMBOLS } from "./patientBoardModel";

const MAX_TEXT_LENGTH = 1_000;
const MAX_BOARD_TEXT_LENGTH = 16_000;
const LOCAL_CHUNK_LENGTH = 220;
const LOCAL_SYNTHESIS_TIMEOUT_MS = 150_000;
const PHRASE_CHUNK_SIZE = 8;
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 30_000;
const ONLINE_VOICE_TIMEOUT_MS = 8_000;
const CACHE_MAX_ENTRIES = 64;
const CACHE_MAX_BYTES = 8 * 1024 * 1024;
const CACHE_TTL_MS = 10 * 60_000;
const RECORDED_VOICES: readonly SpeechVoice[] = [
  {
    voiceURI: "pt-BR-FranciscaNeural",
    name: "Francisca · gravações incluídas",
    lang: "pt-BR",
  },
  {
    voiceURI: "pt-BR-AntonioNeural",
    name: "Antônio · gravações incluídas",
    lang: "pt-BR",
  },
];

interface Playback {
  generation: number;
  key: string;
  callbacks: SpeechCallbacks;
  releaseDownload?: () => void;
  audio: HTMLAudioElement | null;
  objectUrl: string | null;
  closed: boolean;
  started: boolean;
}

interface AudioRequest {
  text: string;
  voice: string;
  rate: number;
  key: string;
}

interface Download {
  controller: AbortController;
  consumers: Set<symbol>;
  promise: Promise<Blob>;
  timer?: ReturnType<typeof setTimeout>;
}

interface PrefetchJob {
  request: AudioRequest;
  owners: Set<symbol>;
  release?: () => void;
}

function bounded(value: number | undefined, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : 1;
}

async function readAudio(response: Response): Promise<Blob> {
  const mediaType = response.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  const declaredSize = Number(response.headers.get("content-length"));
  if (
    !response.ok ||
    mediaType !== "audio/mpeg" ||
    declaredSize > MAX_AUDIO_BYTES
  ) {
    throw new Error("invalid_audio_response");
  }
  // Bound actual bytes too: Content-Length is optional and cannot be trusted alone.
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: ArrayBuffer[] = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > MAX_AUDIO_BYTES) {
          await reader.cancel();
          throw new Error("audio_too_large");
        }
        chunks.push(new Uint8Array(value).buffer);
      }
    } finally {
      reader.releaseLock();
    }
    if (!length) throw new Error("empty_audio");
    return new Blob(chunks, { type: "audio/mpeg" });
  }
  const blob = await response.blob();
  if (!blob.size || blob.size > MAX_AUDIO_BYTES)
    throw new Error("invalid_audio_size");
  return blob;
}

type BundledAudioLookup = (text: string, voice: string) => Blob | undefined;

/** Shares playback between neural synthesis and bundled recordings. A null
 * endpoint permits only on-device processing and is used by the web app. */
export function createEdgeSpeechEngine(
  endpoint: string | null = "/api/tts",
  bundledAudio: BundledAudioLookup = getBundledSpeechAudio,
  localPhrases: ReturnType<typeof createLocalPhraseCache> = createLocalPhraseCache(),
): SpeechEngine {
  const supported =
    typeof window !== "undefined" &&
    typeof Audio === "function" &&
    typeof fetch === "function" &&
    typeof AbortController === "function" &&
    typeof URL.createObjectURL === "function" &&
    typeof URL.revokeObjectURL === "function";
  const voices = [...LOCAL_NEURAL_VOICES, ...RECORDED_VOICES];
  const defaultVoice = endpoint === null ? DEFAULT_LOCAL_NEURAL_VOICE : RECORDED_VOICES[0].voiceURI;
  let generation = 0;
  let current: Playback | null = null;
  let cacheGeneration = 0;
  let cacheBytes = 0;
  const recordings = new Map<string, Blob>();
  const cache = new Map<string, { blob: Blob; expiresAt: number }>();
  const downloads = new Map<string, Download>();
  const backgroundQueue = new Map<string, PrefetchJob>();
  let activeBackground: PrefetchJob | null = null;
  const sentencePreparations = new Set<ReturnType<typeof setTimeout>>();

  function requestFor(text: string, options: SpeechOptions): AudioRequest | null {
    const message = text.trim();
    const voice = isOnlineVoice(options.voiceURI) || voices.some((item) => item.voiceURI === options.voiceURI) ? options.voiceURI! : defaultVoice;
    const maxLength = options.offlineOnly || endpoint === null || isLocalNeuralVoice(voice) || isOnlineVoice(voice)
      ? MAX_BOARD_TEXT_LENGTH : MAX_TEXT_LENGTH;
    if (!message || Array.from(message).length > maxLength) return null;
    const rate = bounded(options.rate, 0.5, 1.5);
    return { text: message, voice, rate, key: JSON.stringify([message, voice, rate]) };
  }

  function bundled(request: AudioRequest): Blob | undefined {
    if (isLocalNeuralVoice(request.voice)) return;
    // Built-in vocabulary is already included in the application download.
    // Its base-rate recording is independent of the user's playback speed.
    const key = JSON.stringify([request.text, request.voice]);
    const existing = recordings.get(key);
    if (existing) return existing;
    try {
      const blob = bundledAudio(request.text, request.voice.replace(/^online:/, ""));
      if (blob?.type === "audio/mpeg" && blob.size > 0 && blob.size <= MAX_AUDIO_BYTES) {
        recordings.set(key, blob);
        return blob;
      }
    } catch {
      // An unavailable asset still permits the normal online synthesis path.
    }
  }

  function phraseClips(texts: readonly string[], request: AudioRequest) {
    // Online voices read whole sentences, with natural intonation, instead of joined words.
    if (isOnlineVoice(request.voice) || !localPhrases.supported || texts.length < 2 || texts.length > MAX_SENTENCE_SYMBOLS) return;
    const labels = texts.map((text) => text.trim());
    if (labels.some((text) => !text) || labels.join(" ") !== request.text) return;
    const clips: Array<{ key: string; blob: Blob }> = [];
    for (const label of labels) {
      const word = requestFor(label, { voiceURI: request.voice });
      const blob = word && bundled(word);
      if (!blob) return;
      clips.push({ key: JSON.stringify([label, request.voice]), blob });
    }
    return clips;
  }

  function prepareSentence(texts: readonly string[], options: SpeechOptions = {}) {
    if (!supported) return () => {};
    const firstChunk = texts.length > 12 ? texts.slice(0, PHRASE_CHUNK_SIZE) : texts;
    const request = requestFor(firstChunk.join(" "), options);
    const clips = request && phraseClips(firstChunk, request);
    if (!clips || localPhrases.get(clips)) return () => {};
    const timer = setTimeout(() => {
      sentencePreparations.delete(timer);
      // Decoding and assembly never play audio or change the visible speech state.
      void localPhrases.prepare(clips).catch(() => {});
    }, 0);
    sentencePreparations.add(timer);
    return () => {
      clearTimeout(timer);
      sentencePreparations.delete(timer);
    };
  }

  function discard(key: string) {
    const previous = cache.get(key);
    if (previous) cacheBytes -= previous.blob.size;
    cache.delete(key);
  }

  function prune() {
    const now = Date.now();
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= now) discard(key);
    }
  }

  function cached(key: string): Blob | undefined {
    prune();
    const entry = cache.get(key);
    if (!entry) return;
    cache.delete(key);
    cache.set(key, entry);
    return entry.blob;
  }

  function remember(key: string, blob: Blob) {
    prune();
    discard(key);
    cache.set(key, { blob, expiresAt: Date.now() + CACHE_TTL_MS });
    cacheBytes += blob.size;
    while (cache.size > CACHE_MAX_ENTRIES || cacheBytes > CACHE_MAX_BYTES) {
      discard(cache.keys().next().value!);
    }
  }

  function acquireDownload(request: AudioRequest) {
    let download = downloads.get(request.key);
    if (!download) {
      const epoch = cacheGeneration;
      const created: Download = {
        controller: new AbortController(),
        consumers: new Set(),
        promise: undefined as unknown as Promise<Blob>,
      };
      downloads.set(request.key, created);
      const local = isLocalNeuralVoice(request.voice) ? request.voice : null;
      created.timer = setTimeout(() => created.controller.abort(new Error("audio_timeout")),
        local ? LOCAL_SYNTHESIS_TIMEOUT_MS : isOnlineVoice(request.voice) ? ONLINE_VOICE_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
      created.promise = (async () => {
        try {
          let blob: Blob;
          if (local) {
            try {
              blob = await synthesizeLocalNeural(request.text, local, request.rate, created.controller.signal);
            } catch (error) {
              if (created.controller.signal.aborted) throw created.controller.signal.reason;
              throw error;
            }
            if (blob.type !== "audio/wav" || !blob.size || blob.size > CACHE_MAX_BYTES) {
              throw new Error("invalid_local_audio");
            }
          } else if (isOnlineVoice(request.voice)) {
            blob = await readAudio(await requestOnlineVoice(request.text, request.voice, created.controller.signal));
          } else {
            if (!endpoint) throw new Error("network_synthesis_disabled");
            const response = await fetch(endpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
              body: JSON.stringify({ text: request.text, voice: request.voice, rate: request.rate }),
              signal: created.controller.signal,
              credentials: "omit",
              cache: "no-store",
              redirect: "error",
            });
            if (created.controller.signal.aborted) throw new Error("aborted_audio");
            blob = await readAudio(response);
          }
          if (created.controller.signal.aborted || epoch !== cacheGeneration)
            throw new Error("aborted_audio");
          remember(request.key, blob);
          return blob;
        } finally {
          clearTimeout(created.timer);
          if (downloads.get(request.key) === created) downloads.delete(request.key);
        }
      })();
      download = created;
    }
    const shared = download;
    const consumer = Symbol();
    shared.consumers.add(consumer);
    let released = false;
    return {
      promise: shared.promise,
      release() {
        if (released) return;
        released = true;
        shared.consumers.delete(consumer);
        if (!shared.consumers.size) {
          clearTimeout(shared.timer);
          shared.controller.abort();
          if (downloads.get(request.key) === shared) downloads.delete(request.key);
        }
      },
    };
  }

  function pumpBackground() {
    if (activeBackground) return;
    for (const [key, job] of backgroundQueue) {
      backgroundQueue.delete(key);
      if (!job.owners.size || cached(key)) continue;
      activeBackground = job;
      const download = acquireDownload(job.request);
      job.release = download.release;
      void download.promise.then(
        () => finishBackground(job, false),
        () => finishBackground(job, true),
      );
      return;
    }
  }

  function finishBackground(job: PrefetchJob, failed: boolean) {
    job.release?.();
    if (activeBackground !== job) return;
    activeBackground = null;
    // An unavailable service must not receive the entire vocabulary in a burst.
    if (failed) backgroundQueue.clear();
    else pumpBackground();
  }

  function prefetch(texts: readonly string[], options: SpeechOptions = {}) {
    if (!supported) return () => {};
    const owner = Symbol();
    for (const text of texts.slice(0, CACHE_MAX_ENTRIES)) {
      const request = requestFor(text, options);
      if (!request || bundled(request) || !endpoint || options.offlineOnly ||
          isLocalNeuralVoice(request.voice) || isOnlineVoice(request.voice) || cached(request.key)) continue;
      if (activeBackground?.request.key === request.key) {
        activeBackground.owners.add(owner);
        continue;
      }
      const queued = backgroundQueue.get(request.key);
      if (queued) queued.owners.add(owner);
      else if (backgroundQueue.size < CACHE_MAX_ENTRIES)
        backgroundQueue.set(request.key, { request, owners: new Set([owner]) });
    }
    pumpBackground();
    return () => {
      for (const [key, job] of backgroundQueue) {
        job.owners.delete(owner);
        if (!job.owners.size) backgroundQueue.delete(key);
      }
      if (activeBackground) {
        activeBackground.owners.delete(owner);
        if (!activeBackground.owners.size) {
          const abandoned = activeBackground;
          activeBackground = null;
          abandoned.release?.();
          pumpBackground();
        }
      }
    };
  }

  const isCurrent = (playback: Playback) =>
    current === playback &&
    !playback.closed &&
    playback.generation === generation;

  function dispose(playback: Playback) {
    if (playback.closed) return;
    playback.closed = true;
    if (current === playback) current = null;
    playback.releaseDownload?.();
    playback.releaseDownload = undefined;
    if (playback.audio) {
      playback.audio.onended = null;
      playback.audio.onerror = null;
      try {
        playback.audio.pause();
        playback.audio.removeAttribute("src");
        playback.audio.load();
      } catch {
        /* Resource release must not interrupt the next selection. */
      }
    }
    if (playback.objectUrl) URL.revokeObjectURL(playback.objectUrl);
    playback.audio = null;
    playback.objectUrl = null;
  }

  function cancel() {
    generation++;
    if (current) dispose(current);
  }

  function fail(playback: Playback, reason: SpeechFailure) {
    if (!isCurrent(playback)) return;
    if (reason !== "not-allowed") discard(playback.key);
    if (reason !== "not-allowed") dispose(playback);
    // A blocked play keeps the bounded blob for a direct, user-initiated retry.
    playback.callbacks.onError(reason);
  }

  function play(playback: Playback): void | Promise<void> {
    if (!isCurrent(playback) || !playback.audio) return;
    try {
      // Keep play() synchronous with retryPlayback's user gesture on mobile Safari.
      const result = playback.audio.play();
      return Promise.resolve(result).then(() => {
        if (!isCurrent(playback) || playback.started) return;
        playback.started = true;
        playback.callbacks.onStart?.();
      }, (cause: unknown) => {
        const name =
          cause && typeof cause === "object" && "name" in cause
            ? cause.name
            : null;
        fail(playback, name === "NotAllowedError" ? "not-allowed" : "failed");
      });
    } catch (cause) {
      const name =
        cause && typeof cause === "object" && "name" in cause
          ? cause.name
          : null;
      fail(playback, name === "NotAllowedError" ? "not-allowed" : "failed");
    }
  }

  function playBlob(playback: Playback, blob: Blob, volume: number, playbackRate = 1, next?: () => void) {
    if (!isCurrent(playback)) return;
    playback.releaseDownload?.();
    playback.releaseDownload = undefined;
    const audio = playback.audio ?? new Audio();
    playback.audio = audio;
    if (playback.objectUrl) URL.revokeObjectURL(playback.objectUrl);
    playback.objectUrl = URL.createObjectURL(blob);
    audio.preload = "auto";
    audio.volume = volume;
    audio.src = playback.objectUrl;
    audio.playbackRate = playbackRate;
    audio.preservesPitch = true;
    audio.onended = () => {
      if (!isCurrent(playback)) return;
      if (next) {
        next();
        return;
      }
      dispose(playback);
      playback.callbacks.onEnd();
    };
    audio.onerror = () => fail(playback, "failed");
    // Cache hits execute play() in the original click, before any await.
    return play(playback);
  }

  function playClips(
    playback: Playback, clips: NonNullable<ReturnType<typeof phraseClips>>,
    volume: number, rate: number,
  ) {
    const size = clips.length > 12 ? PHRASE_CHUNK_SIZE : clips.length;
    function playChunk(offset: number): void | Promise<void> {
      if (!isCurrent(playback)) return;
      const chunk = clips.slice(offset, offset + size);
      const next = offset + size < clips.length ? () => { void playChunk(offset + size); } : undefined;
      const playReady = (blob: Blob) => {
        if (!isCurrent(playback)) return;
        try { return playBlob(playback, blob, volume, rate, next); }
        catch { fail(playback, "failed"); }
      };
      const cachedPhrase = localPhrases.get(chunk);
      if (cachedPhrase) return playReady(cachedPhrase);
      return localPhrases.prepare(chunk).then(playReady, () => fail(playback, "failed"));
    }
    return playChunk(0);
  }

  function playSynthesis(playback: Playback, request: AudioRequest, volume: number, next?: () => void, playbackRate = 1) {
    const fromMemory = cached(request.key);
    if (fromMemory) return playBlob(playback, fromMemory, volume, playbackRate, next);
    const download = acquireDownload(request);
    playback.releaseDownload = download.release;
    return download.promise.then((received) => {
      if (!isCurrent(playback)) return;
      try { return playBlob(playback, received, volume, playbackRate, next); }
      catch { fail(playback, "failed"); }
    }, (error: unknown) => {
      let reason: SpeechFailure = "failed";
      if (isLocalNeuralVoice(request.voice) && error instanceof Error) {
        if (error.message === "audio_timeout") reason = "local-timeout";
        else if (["local_neural_model", "local_neural_unsupported", "local_neural_worker"].includes(error.message)) {
          reason = "local-model";
        } else if (["local_neural_inference", "local_neural_audio", "invalid_local_audio"].includes(error.message)) {
          reason = "local-inference";
        }
      }
      fail(playback, reason);
    });
  }

  function playNeural(playback: Playback, request: AudioRequest, volume: number) {
    const chunks: string[] = [];
    let remaining = request.text;
    // Begin playback of the first bounded chunk without generating the whole
    // composer at once. Splits occur between words to preserve the message.
    while (remaining.length > LOCAL_CHUNK_LENGTH) {
      let boundary = remaining.lastIndexOf(" ", LOCAL_CHUNK_LENGTH);
      if (boundary < 1) boundary = remaining.indexOf(" ", LOCAL_CHUNK_LENGTH);
      if (boundary < 1) break;
      chunks.push(remaining.slice(0, boundary));
      remaining = remaining.slice(boundary + 1).trimStart();
    }
    if (remaining) chunks.push(remaining);
    function playChunk(index: number): void | Promise<void> {
      if (!isCurrent(playback)) return;
      const text = chunks[index];
      // Online audio has a single speed, adjusted during playback, so it can be reused.
      const online = isOnlineVoice(request.voice);
      const rate = online ? 1 : request.rate;
      const segment = { ...request, text, rate, key: JSON.stringify([text, request.voice, rate]) };
      const next = index + 1 < chunks.length ? () => { void playChunk(index + 1); } : undefined;
      try { return playSynthesis(playback, segment, volume, next, online ? request.rate : 1); }
      catch { fail(playback, "failed"); }
    }
    return playChunk(0);
  }

  return {
    supported,
    getVoices: () => voices.map((voice) => ({ ...voice })),
    subscribeVoices: () => () => {},
    canPlayOffline(text, options) {
      const request = requestFor(text, options);
      // The online voice falls back to an on-device voice.
      return Boolean(supported && request && (isLocalNeuralVoice(request.voice) || isOnlineVoice(request.voice) || bundled(request) ||
        (options.segments && phraseClips(options.segments, request))));
    },
    cancel,
    prefetch,
    prepareSentence,
    clearCache() {
      cancel();
      cacheGeneration++;
      backgroundQueue.clear();
      activeBackground?.release?.();
      activeBackground = null;
      for (const download of downloads.values()) {
        clearTimeout(download.timer);
        download.controller.abort();
      }
      downloads.clear();
      recordings.clear();
      for (const timer of sentencePreparations) clearTimeout(timer);
      sentencePreparations.clear();
      localPhrases.clear();
      cache.clear();
      cacheBytes = 0;
    },
    retryPlayback() {
      if (current) return play(current);
    },
    speak(
      text: string,
      options: SpeechOptions,
      callbacks: SpeechCallbacks,
    ) {
      cancel();
      const request = requestFor(text, options);
      if (!supported || !request) {
        callbacks.onError("failed");
        return;
      }
      const playback: Playback = {
        generation: ++generation,
        key: request.key,
        callbacks,
        audio: null,
        objectUrl: null,
        closed: false,
        started: false,
      };
      current = playback;
      try {
        const volume = bounded(options.volume, 0, 1);
        if (isLocalNeuralVoice(request.voice)) return playNeural(playback, request, volume);
        const recording = bundled(request);
        if (isOnlineVoice(request.voice)) {
          // The same voice is already recorded for common words: no request is needed.
          if (recording) return playBlob(playback, recording, volume, request.rate);
          // Safari only allows delayed playback on an element loaded during the tap.
          playback.audio = new Audio();
          playback.audio.load();
          return playNeural(playback, request, volume);
        }
        if (recording) {
          // Selecting a symbol also prepares its PCM for the phrase being built.
          // Playback starts immediately and never awaits this background work.
          if (localPhrases.supported) {
            void localPhrases.prepare([
              { key: JSON.stringify([request.text, request.voice]), blob: recording },
            ]).catch(() => {});
          }
          return playBlob(playback, recording, volume, request.rate);
        }
        const clips = options.segments && phraseClips(options.segments, request);
        if (clips) return playClips(playback, clips, volume, request.rate);
        if (options.offlineOnly || !endpoint) {
          fail(playback, "failed");
          return;
        }
        return playSynthesis(playback, request, volume);
      } catch {
        // Includes HTTP failures, aborted downloads and malformed audio; no body is echoed.
        fail(playback, "failed");
      }
    },
  };
}
