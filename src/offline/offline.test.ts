import { it, expect, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { seal, openVault } from "./vault";
import { merge } from "./sync";
import { MASCOT_PUBLIC_ASSETS } from "../data/mascotAssets";

it("binds the ciphertext to the installation, rejects tampering and wrong secrets", async () => {
  vi.stubGlobal("crypto", webcrypto);
  try {
    const pass = "quatro palavras longas exclusivas";
    const box = await seal(
      "one",
      { account: "private-name", photo: "secret" },
      pass,
    );
    expect(JSON.stringify(box)).not.toContain("private-name");
    expect(await openVault(box, pass)).toMatchObject({
      account: "private-name",
    });
    await expect(openVault({ ...box, id: "other" }, pass)).rejects.toThrow();
    await expect(openVault(box, "outra frase bem comprida")).rejects.toThrow();
    box.body.bytes[0] ^= 1;
    await expect(openVault(box, pass)).rejects.toThrow();
  } finally {
    vi.unstubAllGlobals();
  }
});
it("merges only locally changed preferences and retries idempotently", () => {
  const base = { favorites: ["a"], rate: 1 };
  const local = { ...base, rate: 1.25 };
  const remote = { ...base, favorites: ["b"], columns: 6 };
  const next = merge(base, local, remote);
  expect(next).toEqual({ ...remote, rate: 1.25 });
  expect(merge(base, local, next!)).toEqual(next);
  expect(merge(base, local, { ...remote, rate: 0.75 })).toBeNull();
});
it("does not intercept tokens, private APIs or arbitrary images", () => {
  const handlers: Record<string, Function> = {};
  runInNewContext(readFileSync("scripts/offline-worker.js", "utf8"), {
    URL,
    FILES: ["/index.html"],
    VERSION: "test",
    PICTURES: [2248],
    self: {
      location: { origin: "https://example.org" },
      addEventListener: (name: string, fn: Function) => (handlers[name] = fn),
    },
  });
  for (const path of [
    "/api/board-photo",
    "/api/arasaac-image?id=2248&token=x",
    "/api/arasaac-image?id=999",
    "https://storage.example.org/file",
    "/assets/user.jpg",
  ]) {
    const respondWith = vi.fn();
    handlers.fetch({
      request: new Request(new URL(path, "https://example.org")),
      respondWith,
    });
    expect(respondWith).not.toHaveBeenCalled();
  }
});

it("prepara todas as figuras dos mascotes e atende uma delas sem rede", async () => {
  const handlers: Record<string, Function> = {};
  const origin = "https://example.org";
  const addAll = vi.fn(async (_requests: Request[]) => {});
  const offlineImage = new Response("cached-public-pictogram");
  const match = vi.fn(async () => offlineImage);
  const network = vi.fn(async () => { throw new Error("offline"); });
  runInNewContext(readFileSync("scripts/offline-worker.js", "utf8"), {
    URL, FILES: MASCOT_PUBLIC_ASSETS, VERSION: "mascots-test", PICTURES: [],
    Request: class extends Request {
      constructor(value: string, options: RequestInit) { super(new URL(value, origin), options); }
    },
    caches: { open: async () => ({addAll}), match }, fetch: network,
    self: {location: {origin}, addEventListener: (name: string, fn: Function) => {handlers[name] = fn;}},
  });
  let prepared: Promise<unknown> | undefined;
  handlers.install({waitUntil: (promise: Promise<unknown>) => {prepared = promise;}});
  await prepared;
  const cachedPaths = addAll.mock.calls[0][0].map(request => new URL(request.url).pathname);
  expect(cachedPaths).toEqual(MASCOT_PUBLIC_ASSETS);
  expect(cachedPaths).toContain("/mascotes/ops.webp");
  expect(cachedPaths.every(path => path.startsWith("/mascotes/"))).toBe(true);
  let response: Promise<Response> | undefined;
  handlers.fetch({request: new Request(origin + "/mascotes/pausa.webp"), respondWith: (promise: Promise<Response>) => {response = promise;}});
  expect(await response).toBe(offlineImage);
  expect(network).not.toHaveBeenCalled();
});
