import { getArasaacImageUrl } from "../lib/arasaacPaths";
import generatedCatalog from "./board-catalog.generated.json";
import legacyPictograms from "./legacy-pictograms.json";
import digoManifest from "./digo-pictograms.json";
import generatedDigoArt from "./digo-generated-art.json";

export const digoArtFor = (id: string): string | undefined => (generatedDigoArt as Record<string, string>)[id];

export interface Pictogram {
  id: string;
  label: string;
  symbol: string;
  category: string;
  color: string;
  categories?: readonly string[];
  sourceCategories?: readonly string[];
  spokenText?: string;
  source?: "arasaac" | "text" | "custom" | "digo";
  /** Navigation-only cards are never spoken or saved as communication events. */
  navigationCategory?: string;
  arasaacId?: number;
  imageUrl?: string;
  imagePath?: string;
  reviewStatus?: "verified" | "pending";
  relatedTerms?: readonly string[];
  privateSpeech?: boolean;
  hidden?: boolean;
}

// The original inventory still defines the public audio asset manifest.
export const PICTOGRAMS: Pictogram[] = legacyPictograms;
export const CATEGORIES = [...new Set(PICTOGRAMS.map((item) => item.category))];

const colors = ["#eaf3fb", "#fff0e5", "#efebf9", "#fff3d8", "#eaf4ed", "#fbecef"];
const originalById = new Map(legacyPictograms.map((item) => [item.id, item]));

export const CATALOG_CATEGORIES = [
  ...new Set(generatedCatalog.flatMap((item) => item.categories)),
];

export function normalizeVocabularyText(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim()
    .replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

export function toCategoryId(category: string): string {
  return normalizeVocabularyText(category).replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const CATEGORY_OPTIONS = CATALOG_CATEGORIES.map((label) => ({
  id: toCategoryId(label),
  label,
}));

export function getBoardCategoryOptions(catalog: readonly Pictogram[]) {
  const options = new Map(CATEGORY_OPTIONS.map(({ id, label }) => [id, label]));
  for (const item of catalog) {
    for (const label of item.categories ?? [item.category]) {
      const id = toCategoryId(label);
      if (id && !options.has(id)) options.set(id, label);
    }
  }
  return Array.from(options, ([id, label]) => ({ id, label }));
}

/** Everyday areas of the board (see coreVocabulary) that can also receive custom symbols. */
const EVERYDAY_CATEGORIES = [
  "Alimentos", "Bebidas", "Frutas", "Legumes", "Refeições", "Brinquedos", "Jogos", "Família", "Escola", "Casa",
  "Transportes", "Emoções", "Higiene", "Saúde", "Roupas", "Natureza", "Esportes", "Música", "Rotina", "Objetos pessoais",
];
export const SYMBOL_CATEGORY_OPTIONS = [...new Map([
  ...CATEGORY_OPTIONS, ...EVERYDAY_CATEGORIES.map((label) => ({ id: toCategoryId(label), label })),
].map((option) => [option.id, option])).values()];

const labelsByCategoryId = new Map(SYMBOL_CATEGORY_OPTIONS.map(({ id, label }) => [id, label]));

export function getCategoryLabel(id: string): string {
  return labelsByCategoryId.get(id) ?? id;
}

export const HEALTH_CATEGORIES = [
  "Sintomas", "Partes do corpo", "Intensidade", "Tempo dos sintomas",
  "Atendimento", "Comunicação durante a consulta",
];

export const ESSENTIAL_PICTOGRAM_IDS = [
  "eu", "voce", "sim", "nao", "mais", "ajuda",
  "querer", "precisar", "parar", "ir", "fazer", "agora", "terminado",
];

export const NEEDS_PICTOGRAM_IDS = [
  "agua", "comer", "banheiro", "descansar", "ajuda", "dormir",
];

const everydayTerms = new Map([["querer", "quero"], ["precisar", "preciso"], ["terminado", "acabou"]]);

const originalCatalog: Pictogram[] = generatedCatalog.map((item) => {
  const original = originalById.get(item.id);
  const arasaacId = "arasaacId" in item ? item.arasaacId : undefined;
  const colorIndex = CATALOG_CATEGORIES.indexOf(item.category) % colors.length;
  return {
    id: item.id,
    label: item.label,
    symbol: "", // The visible label is the accessible fallback while awaiting review.
    category: item.category,
    categories: item.categories,
    sourceCategories: item.sourceCategories,
    spokenText: item.speechText,
    source: arasaacId ? "arasaac" : digoArtFor(item.id) ? "digo" : "text",
    reviewStatus: arasaacId ? "verified" : "pending",
    arasaacId,
    imageUrl: digoArtFor(item.id) ?? (arasaacId ? getArasaacImageUrl(arasaacId) : undefined),
    relatedTerms: everydayTerms.has(item.id) ? [...(item.relatedTerms ?? []), everydayTerms.get(item.id)!] : item.relatedTerms,
    color: original?.color ?? colors[colorIndex],
    privateSpeech: item.id !== "agora" && item.id !== "sempre"
      && item.categories.some((category) => HEALTH_CATEGORIES.includes(category)),
  };
});

// The user's original Digo illustrations are local, independent of the ARASAAC service.
const digoWords = digoManifest.filter((item) => !item.navigationCategory);
const digoById = new Map(digoWords.map((item) => [item.id, item]));
const originalIds = new Set(originalCatalog.map((item) => item.id));

function digoWord(item: (typeof digoManifest)[number]): Pictogram {
  return {
    id: item.id, label: item.label, spokenText: item.label, category: item.category,
    categories: item.category.startsWith("Verbos") ? [item.category, "Ações"] : [item.category],
    source: "digo", reviewStatus: item.generated ? "pending" : "verified", symbol: "", color: "#f4effb",
    imageUrl: item.imageUrl,
  };
}

export const CATALOG_PICTOGRAMS: Pictogram[] = [
  ...originalCatalog.map((item): Pictogram => {
    const art = digoById.get(item.id);
    if (!art) return item;
    return {
      ...item, imageUrl: art.imageUrl,
      // Composite vector symbols preserve the underlying official source.
      ...(art.imageUrl.startsWith("/pictograms/digo-generated/") && art.imageUrl.endsWith(".svg") && item.arasaacId
        ? { source: "arasaac" as const }
        : { arasaacId: undefined, source: "digo" as const }),
      reviewStatus: art.generated ? "pending" : "verified",
      categories: item.category.startsWith("Verbos")
        ? [...new Set([...(item.categories ?? [item.category]), "Ações"])]
        : item.categories,
    };
  }),
  ...digoWords.filter((item) => !originalIds.has(item.id)).map(digoWord),
];

export const DIGO_HOME_IDS = digoManifest.map((item) => item.id);
export const DEFAULT_HOME_SYMBOL_IDS = DIGO_HOME_IDS;
export const DIGO_HOME_SHORTCUTS: Pictogram[] = digoManifest
  .filter((item) => item.navigationCategory)
  .map((item) => ({ ...digoWord(item), navigationCategory: item.navigationCategory }));
export function homeCatalog(catalog: readonly Pictogram[]) {
  return [...catalog, ...DIGO_HOME_SHORTCUTS];
}

export function getPictogramSpeech(pictogram: Pictogram): string {
  return pictogram.spokenText?.trim() || pictogram.label;
}

export function searchPictograms(items: readonly Pictogram[], query: string): Pictogram[] {
  const term = normalizeVocabularyText(query);
  if (!term) return [...items];

  return items.flatMap((item) => {
    const label = normalizeVocabularyText(item.label);
    if (label === term) return [{ item, score: 4 }];
    if (label.startsWith(term)) return [{ item, score: 3 }];
    if (term.length >= 2 && label.includes(term)) return [{ item, score: 2 }];
    if (item.relatedTerms?.some((related) => {
      const alias = normalizeVocabularyText(related);
      return alias === term || (term.length >= 3 && alias.startsWith(term));
    })) return [{ item, score: 1 }];
    return [];
  }).sort((left, right) => right.score - left.score).map(({ item }) => item);
}
