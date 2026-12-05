// A random data key per enrollment. Only the wrapped key reaches IndexedDB.
const utf8 = new TextEncoder();
const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));
type Bytes = Uint8Array<ArrayBuffer>;
type Cipher = { iv: Bytes; bytes: Bytes };
export type Box = {
  id: string;
  salt: Bytes;
  credential?: ArrayBuffer;
  wrapped: Cipher;
  body: Cipher;
  revision: string;
};

async function aes(bytes: Bytes) {
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
async function protect(
  key: CryptoKey,
  scope: string,
  data: Bytes,
): Promise<Cipher> {
  const iv = random(12);
  const result = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf8.encode(scope) },
    key,
    data,
  );
  return { iv, bytes: new Uint8Array(result) };
}
async function read(key: CryptoKey, scope: string, cipher: Cipher) {
  return new Uint8Array(
    await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: cipher.iv,
        additionalData: utf8.encode(scope),
      },
      key,
      cipher.bytes,
    ),
  );
}
async function register() {
  const credential = (await navigator.credentials.create({
    publicKey: {
      rp: { name: "Comunica" },
      user: {
        id: random(32),
        name: "Comunica",
        displayName: "Prancha pessoal",
      },
      challenge: random(32),
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
      },
      extensions: { prf: {} } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw Error("cancelled");
  return credential.rawId;
}
async function wrapping(
  salt: Bytes,
  credential: ArrayBuffer | undefined,
  pass: string,
) {
  if (credential) {
    const result = (await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        userVerification: "required",
        allowCredentials: [
          { id: credential, type: "public-key", transports: ["internal"] },
        ],
        extensions: {
          prf: { eval: { first: salt } },
        } as AuthenticationExtensionsClientInputs,
      },
    })) as PublicKeyCredential | null;
    const ext = result?.getClientExtensionResults() as
      { prf?: { results?: { first: ArrayBuffer } } } | undefined;
    if (!ext?.prf?.results?.first) throw Error("PRF unavailable");
    return aes(new Uint8Array(ext.prf.results.first));
  }
  if (pass.trim().length < 16) throw Error("short");
  const material = await crypto.subtle.importKey(
    "raw",
    utf8.encode(pass.normalize("NFC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(
  id: string,
  value: unknown,
  pass?: string,
): Promise<Box> {
  const salt = random(32);
  const credential = pass === undefined ? await register() : undefined;
  const key = await wrapping(salt, credential, pass ?? "");
  const raw = random(32);
  const wrapped = await protect(key, "key/" + id, raw);
  const body = await protect(
    await aes(raw),
    "board/" + id,
    utf8.encode(JSON.stringify(value)),
  );
  raw.fill(0);
  return { id, salt, credential, wrapped, body, revision: crypto.randomUUID() };
}
export async function unlock<T>(box: Box, pass: string) {
  const wrappingKey = await wrapping(box.salt, box.credential, pass);
  const raw = await read(wrappingKey, "key/" + box.id, box.wrapped);
  const key = await aes(raw);
  raw.fill(0);
  const scope = "board/" + box.id;
  const value = JSON.parse(
    new TextDecoder().decode(await read(key, scope, box.body)),
  ) as T;
  return {
    value,
    async update(next: T) {
      return {
        ...box,
        revision: crypto.randomUUID(),
        body: await protect(key, scope, utf8.encode(JSON.stringify(next))),
      };
    },
  };
}
export async function openVault<T = unknown>(box: Box, pass: string) {
  return (await unlock<T>(box, pass)).value;
}

async function db() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("comunica-personal", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("vault");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
// Compare and replace in one transaction so a stale tab cannot undo deletion.
async function transact(change?: (old?: Box) => Box | undefined) {
  const database = await db();
  try {
    return await new Promise<Box | undefined>((resolve, reject) => {
      const tx = database.transaction(
        "vault",
        change ? "readwrite" : "readonly",
      );
      const store = tx.objectStore("vault");
      const req = store.get("current");
      let result: Box | undefined;
      req.onsuccess = () => {
        try {
          result = change ? change(req.result) : req.result;
          if (change) {
            if (result) store.put(result, "current");
            else store.clear();
          }
        } catch {
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? Error("stale"));
    });
  } finally {
    database.close();
  }
}
export const stored = () => transact();
export const erase = () => transact(() => undefined);
export const save = (next: Box, previous?: Box) =>
  transact((old) => {
    if (old?.revision !== previous?.revision) throw Error("stale");
    return next;
  });
