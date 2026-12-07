import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { PasswordInput } from "./PasswordInput";

it("mostra e oculta cada senha pelo botão do olho, sem texto visível", () => {
  render(<>
    <label htmlFor="a">Senha</label><PasswordInput id="a" />
    <label htmlFor="b">Confirmar senha</label><PasswordInput id="b" subject="confirmação da senha" />
  </>);
  const password = screen.getByLabelText("Senha");
  const confirmation = screen.getByLabelText("Confirmar senha");
  const button = screen.getByRole("button", { name: "Mostrar senha" });
  expect(button).toHaveTextContent("");
  fireEvent.click(button);
  expect(password).toHaveAttribute("type", "text");
  expect(confirmation).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("button", { name: "Ocultar senha" }));
  expect(password).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("button", { name: "Mostrar confirmação da senha" }));
  expect(confirmation).toHaveAttribute("type", "text");
});
