import { useSyncExternalStore } from "react";
import { eligible } from "./session";

// A Wi-Fi connection can survive the loss of upstream connectivity. A cache
// miss on our own origin distinguishes that case from an installed shell.
let reachable = navigator.onLine;
let checked = !reachable || !eligible();
let revision = 0;
const listeners = new Set<() => void>();
function publish(value: boolean) {
  reachable = value;
  checked = true;
  for (const listener of listeners) listener();
}
async function probe() {
  const id = ++revision;
  if (!navigator.onLine) {
    publish(false);
    return;
  }
  try {
    const response = await fetch("/favicon.svg?connectivity=1", {
      method: "HEAD",
      cache: "no-store",
      credentials: "same-origin",
      signal: AbortSignal.timeout(4500),
    });
    if (id === revision)
      publish(
        response.ok &&
          response.headers.get("content-type")?.includes("image/svg") === true,
      );
  } catch {
    if (id === revision) publish(false);
  }
}
let timer: number | undefined;
function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    window.addEventListener("online", probe);
    window.addEventListener("offline", probe);
    window.addEventListener("focus", probe);
    if (!checked) void probe();
    timer = window.setInterval(() => {
      if (!reachable && document.visibilityState !== "hidden") void probe();
    }, 15000);
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      window.removeEventListener("online", probe);
      window.removeEventListener("offline", probe);
      window.removeEventListener("focus", probe);
      window.clearInterval(timer);
    }
  };
}
export const useOnline = () => useSyncExternalStore(subscribe, () => reachable);
export const useNetworkChecked = () =>
  useSyncExternalStore(subscribe, () => checked);
