import { beforeEach, expect, it, vi } from "vitest";
import { changeAccountPassword, endOtherSessions, sendAccountRecovery } from "./accountSecurity";
const m = vi.hoisted(() => ({ getSession: vi.fn(), getUser: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(), resetPasswordForEmail: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { auth: { ...m, admin: { signOut: m.signOut } } } }));
beforeEach(() => {
  vi.clearAllMocks();
  m.getSession.mockResolvedValue({ data: { session: { user: { id: "a" }, access_token: "fixture-a" } }, error: null });
  m.getUser.mockResolvedValue({ data: { user: { id: "a", email: "a@example.test" } }, error: null });
  m.updateUser.mockResolvedValue({ error: null }); m.signOut.mockResolvedValue({ error: null }); m.resetPasswordForEmail.mockResolvedValue({ error: null });
});
it("updates only the verified account after validation", async () => {
  await changeAccountPassword("a", "long-safe-password", "long-safe-password");
  expect(m.getUser).toHaveBeenCalledWith("fixture-a");
  expect(m.updateUser).toHaveBeenCalledWith({ password: "long-safe-password" });
});
it("rejects mismatched or short passwords before any mutation", async () => {
  await expect(changeAccountPassword("a", "short", "short")).rejects.toThrow();
  await expect(changeAccountPassword("a", "long-safe-password", "different-password")).rejects.toThrow();
  expect(m.updateUser).not.toHaveBeenCalled();
});
it("rejects a changed session during remote verification", async () => {
  m.getSession.mockResolvedValueOnce({ data: { session: { user: { id: "a" }, access_token: "fixture-a" } }, error: null });
  m.getSession.mockResolvedValue({ data: { session: { user: { id: "b" }, access_token: "fixture-b" } }, error: null });
  await expect(changeAccountPassword("a", "long-safe-password", "long-safe-password")).rejects.toThrow();
  expect(m.updateUser).not.toHaveBeenCalled();
});
it("binds other-session revocation to the captured token", async () => {
  await endOtherSessions("a");
  expect(m.signOut).toHaveBeenCalledWith("fixture-a", "others");
});
it("sends recovery only to the verified account email", async () => {
  await sendAccountRecovery("a");
  expect(m.resetPasswordForEmail).toHaveBeenCalledWith("a@example.test", { redirectTo: `${location.origin}/redefinir-senha` });
});
it("does not mutate another account even when the local user is stale", async () => {
  await expect(endOtherSessions("other")).rejects.toThrow();
  await expect(sendAccountRecovery("other")).rejects.toThrow();
  expect(m.signOut).not.toHaveBeenCalled(); expect(m.resetPasswordForEmail).not.toHaveBeenCalled();
});
