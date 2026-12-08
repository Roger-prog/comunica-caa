import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import manifest from "./digo-pictograms.json";
import { CATALOG_PICTOGRAMS, DIGO_HOME_IDS, homeCatalog } from "./pictograms";
import { categoryWords, homeIdsFor, vocabulary } from "./coreVocabulary";
import { DEFAULT_BOARD_SETTINGS, normalizeBoardSettings } from "../lib/patientBoardModel";

it("uses a 49-card default home with all 32 original illustrations, 17 new ones and no remote images", () => {
  const settings = DEFAULT_BOARD_SETTINGS;
  const catalog = homeCatalog(vocabulary(CATALOG_PICTOGRAMS, settings));
  expect(homeIdsFor(settings)).toEqual(DIGO_HOME_IDS);
  expect(homeIdsFor(normalizeBoardSettings({}))).toEqual(DIGO_HOME_IDS);
  expect(homeIdsFor(normalizeBoardSettings({ coreHome: false }))).toEqual(DIGO_HOME_IDS);
  expect(new Set(DIGO_HOME_IDS).size).toBe(49);
  expect(new Set(manifest.map(item => item.imageUrl)).size).toBe(49);
  expect(readdirSync("public/pictograms/digo").sort()).toEqual(manifest.filter(item => item.imageUrl.startsWith("/pictograms/digo/")).map(item => item.imageUrl.split("/").at(-1)!).sort());
  for (const entry of manifest) {
    const item = catalog.find(i => i.id === entry.id);
    expect(item?.imageUrl).toBe(entry.imageUrl);
    const bytes = readFileSync("public" + entry.imageUrl);
    if (entry.imageUrl.endsWith(".webp")) {
      expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
    } else expect(bytes.toString()).toMatch(/^<svg/);
    expect(bytes.length).toBeGreaterThan(100);
  }
});

it("keeps the folder cards out of the vocabulary and retains individual layouts", () => {
  const settings = DEFAULT_BOARD_SETTINGS;
  const words = vocabulary(CATALOG_PICTOGRAMS, settings);
  expect(words.some(item => item.navigationCategory)).toBe(false);
  expect(categoryWords(words, "Ações", settings).map(item => item.id)).toEqual(expect.arrayContaining(["digo-faco", "digo-pensar", "core-falar"]));
  expect(categoryWords(words, "Perguntas", settings).map(item => item.id)).toEqual(expect.arrayContaining(["o-que", "quem", "onde", "quando"]));
  expect(homeIdsFor({ ...settings, homeSymbols: ["agua", "sim"] })).toEqual(["agua", "sim"]);
});

it("supplies local art for every default vocabulary word, and for all seven imported controls", () => {
  const catalog = vocabulary(CATALOG_PICTOGRAMS, DEFAULT_BOARD_SETTINGS);
  for (const item of catalog) {
    expect(item.imageUrl, item.id).toBeTruthy();
    expect(item.imageUrl, item.id).toMatch(/^\/(?:pictograms\/digo|mascotes\/)/);
    expect(readFileSync("public" + item.imageUrl!).length, item.id).toBeGreaterThan(100);
  }
  for (const name of ["inicio", "categorias", "essencial", "favoritos", "frases-rapidas", "teclado", "ouvir-frase"]) {
    expect(readFileSync(`public/pictograms/digo-controls/${name}.webp`).subarray(8, 12).toString()).toBe("WEBP");
  }
});
