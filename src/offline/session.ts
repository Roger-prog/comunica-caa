import type { Snapshot } from "./devices";
import { erase } from "./vault";
import { clearProfessionalCache } from "./professionalCache";

const marker = "comunica.access.v1";
export const signal = "comunica.privacy.v1";
let activeOwner = "";
let live: Partial<Snapshot> | undefined;
export const activeBoard = () => live;
export function detachBoard() {
  live = undefined;
}
export function retain(value: Partial<Snapshot>) {
  live = value;
}
export function eligible() {
  try {
    return Boolean(localStorage.getItem(marker));
  } catch {
    return false;
  }
}
export function clearMemory() {
  activeOwner = "";
  live = undefined;
  clearProfessionalCache();
  window.speechSynthesis?.cancel();
  window.dispatchEvent(new Event("comunica:forget"));
}
export function forgetDevice(
  action: "logout" | "revoke" | "switch" = "logout",
) {
  const notify = eligible() || Boolean(activeOwner);
  clearMemory();
  void erase().catch(() => {});
  try {
    localStorage.removeItem(marker);
    localStorage.removeItem("comunica-preferences");
    if (notify)
      localStorage.setItem(signal, JSON.stringify({ action, at: Date.now() }));
  } catch {
    /* Memory was cleared even if storage is unavailable. */
  }
}
export async function recognize(account: string) {
  const old = activeOwner;
  activeOwner = account;
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(account),
  );
  if (activeOwner !== account) return;
  const fingerprint = Array.from(new Uint8Array(hash)).join(".");
  const previous = localStorage.getItem(marker);
  if ((old && old !== account) || (previous && previous !== fingerprint)) {
    forgetDevice("switch");
    activeOwner = account;
  }
  if (!previous) await erase().catch(() => {});
  if (activeOwner === account) localStorage.setItem(marker, fingerprint);
  localStorage.removeItem("comunica-preferences");
}
export function keyFor(account?: string, profile?: string) {
  return account ? account + "/" + (profile || "unassigned") : "public-offline";
}
