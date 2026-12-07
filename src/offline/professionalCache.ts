/**
 * Read snapshots only: callers must supply the authenticated account and include
 * the patient ID in patient-specific keys. Offline availability is not a fresh
 * server permission check and must never authorize or replay writes.
 *
 * Snapshot payloads are never persisted in plaintext. The random key and AES-GCM
 * ciphertext live only in sessionStorage, surviving reload in this tab. This is
 * not the durable, user-unlocked personal vault: same-origin scripts and anyone
 * with access to this browser session can obtain the session key.
 */
const PREFIX = "comunica:professional:v1:";
const TTL = 8 * 60 * 60 * 1000;
const MAX_BYTES = 2_000_000;
const MAX_ENTRIES = 40;
const utf8 = new TextEncoder();
let generation = 0;

const accountPrefix = (account: string) => PREFIX + encodeURIComponent(account) + ":";
const entryName = (account: string, key: string) => accountPrefix(account) + "entry:" + encodeURIComponent(key);
const encode = (bytes: Uint8Array<ArrayBuffer>) => {
  let value = "";
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value);
};
const decode = (value: string) => Uint8Array.from(atob(value), char => char.charCodeAt(0));

async function sessionKey(storage: Storage, account: string, create: boolean) {
  const name = accountPrefix(account) + "key";
  let stored = storage.getItem(name);
  if (!stored && create) {
    stored = encode(crypto.getRandomValues(new Uint8Array(32)));
    storage.setItem(name, stored);
  }
  if (!stored) return null;
  const raw = decode(stored);
  try {
    return await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  } finally { raw.fill(0); }
}

type Snapshot = { expires: number; iv: string; body: string };
const aad = (account: string, key: string, expires: number) => utf8.encode(JSON.stringify([PREFIX, account, key, expires]));

export async function readProfessionalCache<T>(account: string, key: string): Promise<T | null> {
  const started = generation;
  try {
    if (!account || !key) return null;
    const storage = sessionStorage;
    const name = entryName(account, key);
    const saved = storage.getItem(name);
    if (!saved) return null;
    const snapshot = JSON.parse(saved) as Snapshot;
    if (!Number.isFinite(snapshot.expires) || snapshot.expires <= Date.now() || snapshot.expires > Date.now() + TTL) {
      storage.removeItem(name);
      return null;
    }
    const cipherKey = await sessionKey(storage, account, false);
    if (!cipherKey || generation !== started) return null;
    const plaintext = await crypto.subtle.decrypt({
      name: "AES-GCM", iv: decode(snapshot.iv), additionalData: aad(account, key, snapshot.expires),
    }, cipherKey, decode(snapshot.body));
    if (generation !== started || snapshot.expires <= Date.now()) return null;
    return JSON.parse(new TextDecoder().decode(plaintext)) as T;
  } catch { return null; }
}

export async function writeProfessionalCache(account: string, key: string, value: unknown): Promise<void> {
  const started = generation;
  try {
    if (!account || !key) return;
    const data = utf8.encode(JSON.stringify(value));
    if (data.byteLength > MAX_BYTES / 2) return;
    const storage = sessionStorage;
    const cipherKey = await sessionKey(storage, account, true);
    if (!cipherKey || generation !== started) return;
    const expires = Date.now() + TTL;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(account, key, expires) }, cipherKey, data);
    if (generation !== started) return;
    const name = entryName(account, key);
    const saved = JSON.stringify({ expires, iv: encode(iv), body: encode(new Uint8Array(body)) });
    // Bound all account snapshots together, evicting the oldest expiry first.
    const entries: { name: string; size: number; expires: number }[] = [];
    for (let i = 0; i < storage.length; i++) {
      const candidate = storage.key(i)!;
      if (!candidate.startsWith(PREFIX) || !candidate.includes(":entry:") || candidate === name) continue;
      const content = storage.getItem(candidate)!;
      let expiry = 0;
      try { expiry = JSON.parse(content).expires || 0; } catch { /* evict corrupt data first */ }
      entries.push({ name: candidate, size: content.length, expires: expiry });
    }
    entries.sort((a, b) => a.expires - b.expires);
    let size = entries.reduce((total, entry) => total + entry.size, saved.length);
    while (entries.length && (entries.length >= MAX_ENTRIES || size > MAX_BYTES || entries[0].expires <= Date.now())) {
      const removed = entries.shift()!;
      storage.removeItem(removed.name);
      size -= removed.size;
    }
    storage.setItem(name, saved);
  } catch { /* Storage/crypto unavailable: leave online operation unaffected. */ }
}

/** Call on sign-out, account revocation and comunica:forget. Cancels pending reads/writes. */
export function clearProfessionalCache(account?: string): void {
  generation++;
  try {
    const prefix = account === undefined ? PREFIX : accountPrefix(account);
    const storage = sessionStorage;
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i)!;
      if (key.startsWith(prefix)) storage.removeItem(key);
    }
  } catch { /* Disabled storage has nothing accessible to restore. */ }
}
