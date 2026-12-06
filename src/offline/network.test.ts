// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useOnline } from "./network";

afterEach(() => vi.unstubAllGlobals());

it("checks connectivity with same-origin access so protected previews are not treated as offline", async () => {
  // A protected preview redirects requests without its access cookie.
  const request = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.credentials === "omit") throw new TypeError("Failed to fetch");
    return new Response(null, { headers: { "content-type": "image/svg+xml" } });
  });
  vi.stubGlobal("fetch", request);
  const { result, unmount } = renderHook(() => useOnline());
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(request).toHaveBeenCalledOnce();
  expect(result.current).toBe(true);
  unmount();
});
