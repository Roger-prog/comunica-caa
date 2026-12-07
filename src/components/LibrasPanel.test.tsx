import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LibrasPanel } from "./LibrasPanel";

function activate() {
  fireEvent.click(screen.getByRole("button", { name: "Ativar Libras" }));
  return document.querySelector("iframe")!;
}
function report(source: Window | null, status: string, origin = "null") {
  act(() => window.dispatchEvent(new MessageEvent("message", {
    source, origin, data: { type: "comunica-vlibras", status },
  })));
}
describe("VLibras", () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  it("isola o guia e mantém o mesmo frame ao minimizar e reabrir", () => {
    render(<LibrasPanel />);
    const frame = activate();
    expect(frame).toHaveAttribute("src", "/vlibras.html");
    expect(frame).toHaveAttribute("sandbox", "allow-scripts");
    report(frame.contentWindow, "ready");
    fireEvent.click(screen.getByRole("button", { name: "Minimizar Libras" }));
    expect(frame).toBeInTheDocument();
    expect(frame).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Reabrir Libras" }));
    expect(document.querySelector("iframe")).toBe(frame);
    expect(frame).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Desativar Libras" }));
    expect(screen.getByRole("button", { name: "Ativar Libras" })).toHaveFocus();
  });
  it("ignora mensagens de outras janelas e origens", () => {
    render(<LibrasPanel />);
    const frame = activate();
    report(window, "ready");
    report(frame.contentWindow, "ready", window.location.origin);
    expect(screen.getByRole("status")).toHaveTextContent("Conectando");
    report(frame.contentWindow, "ready");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
  it("permite reiniciar após erro ou tempo limite", () => {
    vi.useFakeTimers();
    render(<LibrasPanel />);
    const frame = activate();
    report(frame.contentWindow, "error");
    expect(screen.getByRole("status")).toHaveTextContent("indisponível");
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(document.querySelector("iframe")).not.toBe(frame);
    act(() => vi.advanceTimersByTime(20_000));
    expect(screen.getByRole("status")).toHaveTextContent("indisponível");
  });
  it("aguarda a inicialização do avatar e informa falhas na tradução", () => {
    vi.useFakeTimers();
    render(<LibrasPanel />);
    const frame = activate();
    report(frame.contentWindow, "initializing");
    act(() => vi.advanceTimersByTime(20_000));
    expect(screen.getByRole("status")).toHaveTextContent("Preparando");
    report(frame.contentWindow, "ready");
    report(frame.contentWindow, "translation-error");
    expect(screen.getByRole("alert")).toHaveTextContent("falha na tradução");
  });
  it("não transmite conteúdo privado e explica o limite do guia", () => {
    const { rerender } = render(<LibrasPanel integrated selectedText="Água" sentenceText="Minha frase privada" />);
    const frame = activate();
    const send = vi.spyOn(frame.contentWindow!, "postMessage");
    report(frame.contentWindow, "ready");
    rerender(<LibrasPanel integrated selectedText="Outra escolha" sentenceText="Outro conteúdo privado" />);
    expect(send).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Traduzir pictograma|Traduzir frase/ })).not.toBeInTheDocument();
    expect(screen.getByText(/não traduz automaticamente os pictogramas ou a frase composta/)).toBeInTheDocument();
    expect(screen.queryByText(/Minha frase privada|Outro conteúdo privado/)).not.toBeInTheDocument();
  });
});
