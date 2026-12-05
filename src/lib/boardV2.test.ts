import { it, expect } from "vitest";
import { pages } from "./patientBoard";
import {
  DEFAULT_BOARD_SETTINGS as defaults,
  normalizeBoardSettings,
} from "./patientBoardModel";
import {
  vocabulary,
  contexts,
  categoryWords,
  coreIds,
  destinations,
} from "../data/coreVocabulary";
import { CATALOG_PICTOGRAMS } from "../data/pictograms";
it("reads beyond 250 without dropping the last entries and respects abort", async () => {
  const signal = new AbortController();
  const get = async (a: number, b: number) => ({
    data: Array.from({ length: 521 }, (_, i) => i).slice(a, b + 1),
    error: null,
  });
  expect((await pages(get, signal.signal)).data).toHaveLength(521);
  signal.abort();
  await expect(pages(get, signal.signal)).rejects.toThrow();
});
it("all contextual destinations contain words and core references resolve", () => {
  const items = vocabulary(CATALOG_PICTOGRAMS, defaults);
  expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  for (const id of coreIds)
    expect(
      items.some((i) => i.id === id),
      id,
    ).toBe(true);
  for (const groups of Object.values(contexts))
    for (const group of groups)
      expect(
        categoryWords(items, group, defaults).length,
        group,
      ).toBeGreaterThan(0);
  const want = items.find((i) => i.label === "Quero")!;
  expect(destinations(want, defaults)).toContain("Bebidas");
});
it("preserves independent layouts, hidden slots and breaks cyclic folders", () => {
  const d = normalizeBoardSettings({
    ...defaults,
    layouts: { "4x12": ["eu", "agua"], "6x24": ["agua", "eu"] },
    hidden: ["eu"],
    folders: { A: "B", B: "A" },
  });
  expect(d.layouts["4x12"]![1]).toBe("agua");
  expect(d.layouts["6x24"]![0]).toBe("agua");
  expect(d.folders.A).toBe("");
});
it("keeps contextual navigation after renaming and allows explicit removal", () => {
  const items = vocabulary(CATALOG_PICTOGRAMS, defaults);
  const want = { ...items.find((i) => i.label === "Quero")!, label: "Me dá" };
  expect(destinations(want, defaults)).toContain("Bebidas");
  expect(
    destinations(want, { ...defaults, contexts: { [want.id]: [] } }),
  ).toEqual([]);
  expect(
    destinations(
      items.find((i) => i.id === "querer")!,
      defaults,
    ),
  ).toContain("Bebidas");
});
