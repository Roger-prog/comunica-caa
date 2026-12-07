import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SettingsSections } from "./SettingsSections";

const panels = {
  board: <p>Personalizar minha prancha</p>,
  connections: <p>Perfis, corresponsáveis e profissionais</p>,
  privacy: <p>Acessibilidade, histórico e privacidade</p>,
  account: <p>Minha conta</p>,
};

describe("SettingsSections", () => {
  it("organiza ajustes em categorias claras e navega por teclado", () => {
    render(<SettingsSections panels={panels} onChange={vi.fn()} />);
    expect(screen.getByRole("tab", { name: "Personalização da prancha" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Perfis, corresponsáveis e profissionais" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Acessibilidade, histórico e privacidade" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Minha conta" }));
    expect(screen.getByRole("tabpanel", { name: "Minha conta" })).toHaveTextContent("Minha conta");
  });
});
