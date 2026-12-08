import { existsSync } from "node:fs";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { categoryArtUrl, CategoryPicture } from "./CategoryPicture";
import { CATALOG_PICTOGRAMS, getBoardCategoryOptions } from "../data/pictograms";
import { vocabulary } from "../data/coreVocabulary";
import { DEFAULT_BOARD_SETTINGS } from "../lib/patientBoardModel";

describe("Digo category pictures", () => {
  it("assigns local artwork to every built-in category, including context vocabulary", () => {
    const catalog = vocabulary(CATALOG_PICTOGRAMS, DEFAULT_BOARD_SETTINGS);
    const categories = getBoardCategoryOptions(catalog);
    expect(categories.length).toBeGreaterThan(30);
    for (const { id } of categories) {
      const source = categoryArtUrl(id, catalog);
      expect(source, id).toMatch(/^\/(?:pictograms\/digo[-/]|mascotes\/)/);
      expect(existsSync("public" + source), id).toBe(true);
      expect(source, id).not.toBe("/pictograms/digo-controls/categorias.webp");
    }
  });
  it("keeps a patient's explicit category image selection", () => {
    const { container } = render(<CategoryPicture categoryId="animais" override={7114} />);
    expect(container.querySelector("img")).toHaveAttribute("src", "/pictograms/7114.png");
  });
  it("uses the local category icon for an empty custom category", () => {
    expect(categoryArtUrl("minha-categoria", [])).toBe("/pictograms/digo-controls/categorias.webp");
  });
});
