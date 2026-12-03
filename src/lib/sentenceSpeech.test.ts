import { expect, it } from "vitest";
import { composeSymbolSentence } from "./sentenceSpeech";

it("compõe uma frase com pausas, ordem e repetições, preservando os rótulos", () => {
  const labels = ["Eu quero", "água", "água"];
  expect(composeSymbolSentence(labels)).toBe("Eu quero, água, água.");
  expect(labels).toEqual(["Eu quero", "água", "água"]);
});

it("respeita perguntas e pontuação já escrita", () => {
  expect(composeSymbolSentence(["Olá!", "Como você está?"])).toBe("Olá! Como você está?");
  expect(composeSymbolSentence(["", "Água"])).toBe("Água.");
  expect(composeSymbolSentence([])).toBe("");
});
