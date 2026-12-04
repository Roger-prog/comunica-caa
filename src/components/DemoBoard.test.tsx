import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { DemoBoard } from "./DemoBoard";

it("compõe, pontua, fala e desfaz sem exigir uma conta", () => {
  const speak = vi.fn();
  vi.stubGlobal("speechSynthesis", { speak, cancel: vi.fn() });
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  try {
    render(<MemoryRouter><DemoBoard /></MemoryRouter>);
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    for (const word of ["Eu", "quero", "água", "gelada", "por favor"]) click(word);
    click("Ouvir exemplo");
    expect(speak).toHaveBeenCalledWith(expect.objectContaining({ text: "Eu quero água gelada, por favor.", lang: "pt-BR" }));
    click("Retirar última palavra");
    expect(screen.getByText("Eu quero água gelada.")).toBeInTheDocument();
    click("Limpar exemplo");
    expect(screen.getByRole("button", { name: "Ouvir exemplo" })).toBeDisabled();
  } finally {
    vi.unstubAllGlobals();
  }
});
