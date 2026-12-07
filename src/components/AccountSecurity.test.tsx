import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AccountSecurity } from "./AccountSecurity";
const m = vi.hoisted(() => ({ changeAccountPassword: vi.fn(), endOtherSessions: vi.fn(), sendAccountRecovery: vi.fn() }));
vi.mock("../lib/accountSecurity", () => m);
const user = { id: "a", name: "Ana", email: "a@example.test", role: "responsavel" as const, emailConfirmed: true };
beforeEach(() => { vi.clearAllMocks(); m.changeAccountPassword.mockResolvedValue(undefined); m.endOtherSessions.mockResolvedValue(undefined); m.sendAccountRecovery.mockResolvedValue(undefined); });
it("reveals passwords on demand and prevents mismatched confirmation", () => {
  render(<AccountSecurity user={user} />);
  fireEvent.click(screen.getByRole("button", { name: "Alterar senha" }));
  const password = screen.getByLabelText("Nova senha");
  expect(password).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByLabelText("Mostrar senhas"));
  expect(password).toHaveAttribute("type", "text");
  fireEvent.change(password, { target: { value: "long-safe-password" } });
  fireEvent.change(screen.getByLabelText("Confirmar nova senha"), { target: { value: "different-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
  expect(screen.getByRole("alert")).toHaveTextContent(/não coincidem/);
  expect(m.changeAccountPassword).not.toHaveBeenCalled();
});
it("clears credential fields after a successful update", async () => {
  render(<AccountSecurity user={user} />);
  fireEvent.click(screen.getByRole("button", { name: "Alterar senha" }));
  fireEvent.change(screen.getByLabelText("Nova senha"), { target: { value: "long-safe-password" } });
  fireEvent.change(screen.getByLabelText("Confirmar nova senha"), { target: { value: "long-safe-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Senha alterada/));
  fireEvent.click(screen.getByRole("button", { name: "Alterar senha" }));
  expect(screen.getByLabelText("Nova senha")).toHaveValue("");
});
it("never sends security operations in the demo", () => {
  render(<AccountSecurity user={user} preview />);
  for (const button of screen.getAllByRole("button")) { expect(button).toBeDisabled(); fireEvent.click(button); }
  expect(m.changeAccountPassword).not.toHaveBeenCalled(); expect(m.endOtherSessions).not.toHaveBeenCalled(); expect(m.sendAccountRecovery).not.toHaveBeenCalled();
});
it("reports failures without exposing server diagnostics or false success", async () => {
  m.endOtherSessions.mockRejectedValue(new Error("secret server diagnostics"));
  render(<AccountSecurity user={user} />);
  fireEvent.click(screen.getByRole("button", { name: "Encerrar outras sessões" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/Não foi possível/);
  await waitFor(() => expect(screen.getByRole("button", { name: "Encerrar outras sessões" })).toBeEnabled());
  expect(screen.queryByText(/secret server/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Outras sessões encerradas/)).not.toBeInTheDocument();
});
