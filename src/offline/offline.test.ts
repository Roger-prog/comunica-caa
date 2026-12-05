import { it, expect, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { seal, openVault } from "./vault";
import { merge } from "./sync";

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
