// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { clearProfessionalCache, readProfessionalCache, writeProfessionalCache } from "./professionalCache";

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  sessionStorage.clear();
  clearProfessionalCache();
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("stores encrypted snapshots isolated by account and patient", async () => {
  await writeProfessionalCache("account-a", "patient-a/boards", { name: "private patient name" });
  await writeProfessionalCache("account-a", "patient-b/boards", ["second board"]);
  expect(JSON.stringify(sessionStorage)).not.toContain("private patient name");
  expect(await readProfessionalCache("account-a", "patient-a/boards")).toEqual({ name: "private patient name" });
  expect(await readProfessionalCache("account-a", "patient-b/boards")).toEqual(["second board"]);
  expect(await readProfessionalCache("account-b", "patient-a/boards")).toBeNull();
  expect(localStorage.length).toBe(0);
});

it("survives module reload in the same browser session", async () => {
  await writeProfessionalCache("a", "p/boards", ["board"]);
  vi.resetModules();
  const fresh = await import("./professionalCache");
  expect(await fresh.readProfessionalCache("a", "p/boards")).toEqual(["board"]);
});

it("rejects ciphertext moved to a different patient or account", async () => {
  await writeProfessionalCache("a", "p1", ["one"]);
  await writeProfessionalCache("a", "p2", ["two"]);
  const entries = Object.keys(sessionStorage).filter(key => key.includes(":entry:"));
  sessionStorage.setItem(entries[1], sessionStorage.getItem(entries[0])!);
  expect(await readProfessionalCache("a", "p2")).toBeNull();
});

it("rejects corrupted snapshots and expired snapshots", async () => {
  await writeProfessionalCache("a", "p", ["board"]);
  const entry = Object.keys(sessionStorage).find(key => key.includes(":entry:"))!;
  const saved = sessionStorage.getItem(entry)!;
  sessionStorage.setItem(entry, "broken ciphertext");
  expect(await readProfessionalCache("a", "p")).toBeNull();
  sessionStorage.setItem(entry, saved);
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 8 * 60 * 60 * 1000 + 1);
  expect(await readProfessionalCache("a", "p")).toBeNull();
});

it("clears one account without removing another or unrelated storage", async () => {
  await writeProfessionalCache("a", "p", ["one"]);
  await writeProfessionalCache("b", "p", ["two"]);
  sessionStorage.setItem("unrelated", "keep");
  clearProfessionalCache("a");
  expect(await readProfessionalCache("a", "p")).toBeNull();
  expect(await readProfessionalCache("b", "p")).toEqual(["two"]);
  clearProfessionalCache();
  expect(await readProfessionalCache("b", "p")).toBeNull();
  expect(sessionStorage.getItem("unrelated")).toBe("keep");
});

it("cannot resurrect snapshots when cleared during encryption", async () => {
  const pending = writeProfessionalCache("a", "p", ["board"]);
  clearProfessionalCache();
  await pending;
  expect(await readProfessionalCache("a", "p")).toBeNull();
  expect(sessionStorage.length).toBe(0);
});

it("fails closed when storage is disabled and ignores oversized snapshots", async () => {
  await writeProfessionalCache("a", "p", "x".repeat(2_000_000));
  expect(await readProfessionalCache("a", "p")).toBeNull();
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw Error("disabled"); });
  await expect(writeProfessionalCache("a", "p", ["board"])).resolves.toBeUndefined();
  expect(await readProfessionalCache("a", "p")).toBeNull();
  expect(() => clearProfessionalCache()).not.toThrow();
});
