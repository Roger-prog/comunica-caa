import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import sourceCatalog from "./board-catalog.generated.json";
import illustrations from "./mascot-pictograms.generated.json";
import { CATALOG_PICTOGRAMS, getPictogramSpeech } from "./pictograms";
import { applyPatientBoard } from "../lib/boardPresentation";
import { DEFAULT_BOARD_SETTINGS } from "../lib/patientBoardModel";

describe("pictogramas dos mascotes", () => {
  it("cobre exatamente os 239 cartões sem imagem e preserva os pictogramas existentes", () => {
    const missing = sourceCatalog.filter(item => !("arasaacId" in item));
    expect(missing).toHaveLength(239);
    expect(new Set(illustrations.map(item => item.id))).toEqual(new Set(missing.map(item => item.id)));
    expect(illustrations).toHaveLength(missing.length);
    for (const original of sourceCatalog) {
      const current = CATALOG_PICTOGRAMS.find(item => item.id === original.id)!;
      expect(current.label).toBe(original.label);
      expect(current.categories).toEqual(original.categories);
      expect(getPictogramSpeech(current)).toBe(original.speechText);
      if ("arasaacId" in original) {
        expect(current).toMatchObject({ source: "arasaac", arasaacId: original.arasaacId });
        expect(current.imageUrl).toBe("/api/arasaac-image?id=" + original.arasaacId);
      } else {
        expect(current).toMatchObject({ source: "mascot", reviewStatus: "illustrated" });
        expect(current.imageUrl).toMatch(/^\/mascotes\/[a-z0-9-]+\.(webp|svg)$/);
      }
    }
    expect(CATALOG_PICTOGRAMS.every(item => item.imageUrl)).toBe(true);
  });

  it("entrega todos os arquivos localmente, sem imagens externas dentro dos diagramas", () => {
    for (const item of illustrations) {
      const file = resolve("public", "." + item.imageUrl);
      expect(existsSync(file), item.id).toBe(true);
      if (item.imageUrl.endsWith(".svg")) {
        const svg = readFileSync(file, "utf8");
        expect(svg).toContain("data:image/webp;base64,");
        expect(svg).not.toMatch(/<script|<foreignObject|onload=|href=["']https?:/i);
      }
    }
  });

  it("mantém distinções de intensidade e reaproveita a figura apenas nas variações do conceito", () => {
    const image = (id: string) => illustrations.find(item => item.id === id)!.imageUrl;
    expect(image("meu")).toBe(image("minha"));
    expect(image("sou")).toBe(image("e-verbo"));
    expect(image("colocar")).not.toBe(image("pegar"));
    expect(new Set(["nenhuma-dor", "dor-leve", "dor-moderada", "dor-forte", "dor-muito-forte"].map(image)).size).toBe(5);
    expect(image("embaixo")).not.toBe(image("sobre"));
    expect(image("ainda-nao")).not.toBe(image("ja"));
  });

  it("preserva a prioridade da imagem escolhida pelo responsável ou profissional", () => {
    const result = applyPatientBoard({settings: DEFAULT_BOARD_SETTINGS, settingsVersion: 1, symbols: [],
      overrides: [{ crianca_id: "patient", symbol_id: "quarto-ordinal", arasaac_id: 2248, updated_at: "2026-12-06", reviewed_by: "guardian" }]});
    expect(result.find(item => item.id === "quarto-ordinal")).toMatchObject({ source: "arasaac", arasaacId: 2248, imageUrl: "/api/arasaac-image?id=2248" });
  });
});
