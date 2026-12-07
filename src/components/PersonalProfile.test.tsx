import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PersonalProfile } from "./PersonalProfile";

vi.mock("../lib/supabase", () => ({ supabase: null }));
beforeEach(() => localStorage.clear());

describe("PersonalProfile", () => {
  it("mostra dados pessoais e salva nome no modo demonstração", () => {
    render(<PersonalProfile preview user={{ id: "demo", name: "Maria Digo", email: "responsavel@digo.demo", role: "responsavel", emailConfirmed: true }} onSignOut={vi.fn()} />);
    const name = screen.getByRole("textbox", { name: "Nome de exibição" });
    fireEvent.change(name, { target: { value: "Maria Teste" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(localStorage.getItem("digo-demo-profile-name")).toBe("Maria Teste");
    expect(screen.getByRole("status")).toHaveTextContent("Perfil demonstrativo");
  });

  it("separa rede de apoio da conta pessoal", () => {
    render(<PersonalProfile preview user={{ id: "demo", name: "Maria Digo", email: "responsavel@digo.demo", role: "responsavel", emailConfirmed: true }} onSignOut={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Informações pessoais" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Segurança e privacidade" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Corresponsáveis e profissionais/ })).toHaveAttribute("href", "/demonstracao/ajustes?secao=connections");
  });
});
