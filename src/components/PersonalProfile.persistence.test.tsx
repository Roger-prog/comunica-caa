import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PersonalProfile } from "./PersonalProfile";
const mocks = vi.hoisted(() => ({ update: vi.fn(), upsert: vi.fn(), getSession: vi.fn(), getUser: vi.fn() }));
vi.mock("../lib/supabase", () => ({ supabase: {
  from: () => ({ update: mocks.update, upsert: mocks.upsert, select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
  auth: { getSession: mocks.getSession, getUser: mocks.getUser },
} }));
const user = { id: "account", name: "Maria Digo", email: "maria@example.test", role: "responsavel" as const, emailConfirmed: true };
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear();
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: "fixture-token", user: { id: user.id } } }, error: null });
  mocks.getUser.mockResolvedValue({ data: { user: { id: user.id } }, error: null });
  mocks.update.mockReturnValue({ eq: () => ({ select: () => ({ single: async () => ({ data: { id: user.id }, error: null }) }) }) });
  mocks.upsert.mockResolvedValue({ error: null });
});
describe("PersonalProfile persistence", () => {
  it("persists the authenticated display name and refreshes the session", async () => {
    const onSaved = vi.fn();
    render(<PersonalProfile user={user} onSignOut={vi.fn()} {...{ onSaved }} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Nome de exibição" }), { target: { value: "Maria Teste" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith({ nome: "Maria Teste" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(localStorage.getItem("digo-demo-profile-name")).toBeNull();
  });
  it("never announces success after a rejected database write", async () => {
    mocks.update.mockReturnValue({ eq: () => ({ select: () => ({ single: async () => ({ data: null, error: { message: "sensitive server diagnostic" } }) }) }) });
    render(<PersonalProfile user={user} onSignOut={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Não foi possível salvar/);
    expect(screen.queryByText(/sensitive server diagnostic/)).not.toBeInTheDocument();
    expect(screen.queryByText(/foram registradas/)).not.toBeInTheDocument();
  });
});
