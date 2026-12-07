import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DemoConnections } from "./DemoConnections";

describe("DemoConnections", () => {
  it("gera convites fictícios sem indicar envio real", () => {
    render(<DemoConnections />);
    fireEvent.click(screen.getByRole("button", { name: "Gerar convite fictício" }));
    expect(screen.getByText("Código: 012345")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Gerar convite profissional fictício" }));
    expect(screen.getByText("Código: 654321")).toBeInTheDocument();
    expect(screen.getByText(/Operações demonstrativas/)).toBeInTheDocument();
  });
});
