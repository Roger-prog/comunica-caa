import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountOptionsRow } from "../lib/database.types";
import { AccountOptions } from "./AccountOptions";

const { rpc, update } = vi.hoisted(() => ({ rpc: vi.fn(), update: vi.fn() }));
vi.mock("../lib/supabase", () => ({ supabase: { rpc, from: () => ({ update }) } }));
vi.mock("./AccountDeletion", () => ({ AccountDeletion: () => null }));

const user = { id: "account-id", name: "Ana", email: "ana@exemplo.com", role: "responsavel" as const, emailConfirmed: true };
const single = <T,>(data: T) => {
  const query = { abortSignal: () => query, single: () => Promise.resolve({ data, error: null }) };
  return query;
};

describe("Tipos de perfil", () => {
  let account: AccountOptionsRow;
  beforeEach(() => {
    account = {
      roles: ["responsavel"], professional_pending: false, professional_category: null,
      professional_registration: null, professional_validated: false,
    };
    rpc.mockReset();
    rpc.mockImplementation((name) => {
      if (name === "get_caa_account_options") return single(account);
      if (name === "request_caa_account_role") account = { ...account, professional_pending: true, professional_rejected: false };
      return Promise.resolve({ error: null });
    });
  });

  it("envia o perfil profissional para validação sem oferecê-lo para troca", async () => {
    render(<AccountOptions user={user} signOut={vi.fn()} onRoleChanged={vi.fn()} />);
    const selector = await screen.findByLabelText("Perfil em uso");
    expect(selector).toBeDisabled();
    expect(within(selector).getAllByRole("option")).toHaveLength(1);
    expect(screen.getByText("Categoria profissional não informada")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Solicitar perfil profissional" }));
    const send = screen.getByRole("button", { name: "Enviar para validação" });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Categoria profissional"), { target: { value: "Fisioterapeuta" } });
    fireEvent.change(screen.getByLabelText(/registro profissional/i), { target: { value: "CREFITO 123" } });
    fireEvent.click(send);
    expect(await screen.findByText("Validação pendente")).toBeVisible();
    expect(rpc).toHaveBeenCalledWith("request_caa_account_role", {
      p_expected_user_id: user.id, p_role: "fonoaudiologo", p_category: "Fisioterapeuta", p_registration: "CREFITO 123",
    });
    expect(rpc).not.toHaveBeenCalledWith("switch_caa_account_role", expect.anything());
  });

  it("mostra recusa e permite reenviar uma profissão sem número de conselho", async () => {
    account = { ...account, professional_rejected: true, professional_category: "Professor" };
    render(<AccountOptions user={user} signOut={vi.fn()} onRoleChanged={vi.fn()} />);
    expect(await screen.findByText("Validação recusada")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Refazer solicitação de perfil profissional" }));
    expect(screen.getByLabelText("Categoria profissional")).toHaveValue("Professor");
    expect(screen.getByLabelText("Registro profissional (se houver)")).not.toBeRequired();
    fireEvent.click(screen.getByRole("button", { name: "Enviar para validação" }));
    expect(await screen.findByText("Validação pendente")).toBeVisible();
    expect(rpc).toHaveBeenCalledWith("request_caa_account_role", {
      p_expected_user_id: user.id, p_role: "fonoaudiologo", p_category: "Professor", p_registration: null,
    });
  });

  it("atualiza a situação profissional usando a decisão do servidor", async () => {
    account = { ...account, professional_pending: true, professional_category: "Terapeuta ocupacional", professional_registration: "Registro A" };
    render(<AccountOptions user={user} signOut={vi.fn()} onRoleChanged={vi.fn()} />);
    expect(await screen.findByText("Validação pendente")).toBeVisible();
    expect(screen.getByText("Terapeuta ocupacional · Registro A")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Salvar dados profissionais" })).not.toBeInTheDocument();
    account = { ...account, roles: ["fonoaudiologo", "responsavel"], professional_pending: false, professional_validated: true };
    fireEvent.click(screen.getByRole("button", { name: "Atualizar situação" }));
    expect(await screen.findByText("Profissional verificado")).toBeVisible();
    expect(screen.getByRole("option", { name: "Fonoaudiólogo / Profissional" })).toBeInTheDocument();
  });

  it("troca somente para um segundo papel autorizado", async () => {
    account.roles.push("fonoaudiologo");
    const refresh = vi.fn().mockResolvedValue(undefined);
    render(<AccountOptions user={user} signOut={vi.fn()} onRoleChanged={refresh} />);
    fireEvent.change(await screen.findByLabelText("Perfil em uso"), { target: { value: "fonoaudiologo" } });
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith("switch_caa_account_role", {
      p_expected_user_id: user.id, p_role: "fonoaudiologo",
    });
  });

  it("distingue a categoria declarada da validação profissional", async () => {
    account = { ...account, roles: ["fonoaudiologo"], professional_category: "Médico" };
    update.mockReturnValue({ eq: () => ({ select: () => single({ id: user.id }) }) });
    render(<AccountOptions user={{ ...user, role: "fonoaudiologo" }} signOut={vi.fn()} onRoleChanged={vi.fn()} />);
    const select = await screen.findByLabelText("Categoria profissional");
    expect(select).toHaveValue("Médico");
    expect(screen.getByText("Categoria declarada")).toBeVisible();
    fireEvent.change(select, { target: { value: "Psicólogo" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar dados profissionais" }));
    expect(await screen.findByText("Dados profissionais salvos.")).toBeVisible();
    expect(update).toHaveBeenCalledWith({ professional_category: "Psicólogo", professional_registration: null });
  });
});
