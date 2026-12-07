import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWorkspace } from "./useWorkspace";

const { from } = vi.hoisted(() => ({ from: vi.fn(() => { throw new Error("Unexpected demo network request"); }) }));
vi.mock("../lib/supabase", () => ({ supabase: { from } }));

beforeEach(() => { localStorage.clear(); from.mockClear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("demo workspace", () => {
  it("restores created profiles and the selected profile after reload", async () => {
    const first = renderHook(() => useWorkspace(null, true));
    await act(async () => { await first.result.current.addChild("Perfil fictício"); });
    const id = first.result.current.selectedId;
    expect(id).toMatch(/^demo-[a-z0-9-]+$/);
    first.unmount();
    const reloaded = renderHook(() => useWorkspace(null, true));
    expect(reloaded.result.current.children).toHaveLength(2);
    expect(reloaded.result.current.selectedChild?.nome).toBe("Perfil fictício");
    expect(reloaded.result.current.selectedId).toBe(id);
    expect(from).not.toHaveBeenCalled();
  });

  it("keeps recorded history separate for each demo profile across reloads", async () => {
    const first = renderHook(() => useWorkspace(null, true));
    act(() => first.result.current.recordMessage("Mensagem do primeiro perfil"));
    await act(async () => { await first.result.current.addChild("Outro perfil fictício"); });
    expect(first.result.current.events).toEqual([]);
    act(() => first.result.current.recordMessage("Mensagem do segundo perfil"));
    const secondId = first.result.current.selectedId;
    first.unmount();
    const reloaded = renderHook(() => useWorkspace(null, true));
    expect(reloaded.result.current.events.map((event) => event.rotulo)).toEqual(["Mensagem do segundo perfil"]);
    act(() => reloaded.result.current.setSelectedId("demo"));
    expect(reloaded.result.current.events.map((event) => event.rotulo)).toEqual(["Mensagem do primeiro perfil"]);
    act(() => reloaded.result.current.setSelectedId(secondId));
    expect(reloaded.result.current.events).toHaveLength(1);
    expect(from).not.toHaveBeenCalled();
  });

  it("does not read or write demo storage in a real workspace", () => {
    const get = vi.spyOn(Storage.prototype, "getItem");
    const set = vi.spyOn(Storage.prototype, "setItem");
    const real = renderHook(() => useWorkspace(null, false));
    expect(real.result.current.children).toEqual([]);
    expect(real.result.current.events).toEqual([]);
    expect(get).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  it("keeps demo usable but warns when browser persistence is unavailable", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    const demo = renderHook(() => useWorkspace(null, true));
    await act(async () => { await demo.result.current.addChild("Perfil temporário"); });
    act(() => demo.result.current.recordMessage("Teste temporário"));
    expect(demo.result.current.events).toHaveLength(1);
    expect(demo.result.current.saveError).toMatch(/navegador/i);
    expect(from).not.toHaveBeenCalled();
  });
});
