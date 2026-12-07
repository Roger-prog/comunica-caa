import quickPhrases from "../data/default-quick-phrases.json";
import { isArasaacId } from "./arasaacPaths";
import { LOCAL_NEURAL_VOICES } from "./localNeuralVoices";
import { DEFAULT_BOARD_VOICE, ONLINE_VOICES } from "./onlineVoices";
import { LOCAL_SPEECH_VOICE } from "./speechEngine";

export type BoardQuickPhrase = { id: string; label: string; text: string };
export const MAX_QUICK_PHRASES = 24;
export const MIN_SENTENCE_SYMBOLS = 8;
export const MAX_SENTENCE_SYMBOLS = 80;
export const DEFAULT_QUICK_PHRASES: BoardQuickPhrase[] = quickPhrases;

export type BoardSettings = {
  coreHome: boolean;
  volume: number;
  contextMode: "automatic" | "manual" | "off";
  memberships: Record<string, string[]>;
  contexts: Record<string, string[]>;
  folders: Record<string, string>;
  labels: Record<string, string>;
  speech: Record<string, string>;
  colors: Record<string, string>;
  hidden: string[];
  activities: string[];
  repeatDelay: number;
  columns: number;
  cardSize: "compact" | "regular" | "large";
  imageSize: "small" | "regular" | "large";
  labelSize: "regular" | "large" | "extra";
  spacing: "compact" | "regular" | "loose";
  contrast: boolean;
  pageSize: number;
  categoryPageSize: number;
  enabledCategories: string[] | null;
  categoryOrder: string[];
  favoriteCategories: string[];
  categoryImages: Record<string, number>;
  favorites: string[];
  layouts: Record<string,string[]|null>;
  homeSymbols: string[] | null;
  symbolOrder: Record<string, string[]>;
  voiceURI: string;
  rate: number;
  speakOnSelect: boolean;
  scanningEnabled: boolean;
  scanIntervalMs: number;
  historyRecording: boolean;
  maxSentenceSymbols: number;
  quickPhrasesEnabled: boolean;
  quickPhrases: BoardQuickPhrase[];
};

export const DEFAULT_BOARD_SETTINGS: BoardSettings = {
  coreHome: true, volume: 1, contextMode: "automatic",
  memberships: {}, contexts: {}, folders: {}, labels: {}, speech: {}, colors: {},
  hidden: [], activities: [], repeatDelay: 0,
  columns: 7,
  cardSize: "compact",
  imageSize: "regular",
  labelSize: "regular",
  spacing: "compact",
  contrast: false,
  pageSize: 49,
  categoryPageSize: 8,
  enabledCategories: null,
  categoryOrder: [],
  favoriteCategories: [],
  categoryImages: {},
  favorites: [],
  layouts:{},homeSymbols: null,
  symbolOrder: {},
  voiceURI: DEFAULT_BOARD_VOICE,
  rate: 1,
  speakOnSelect: true,
  scanningEnabled: false,
  scanIntervalMs: 1500,
  historyRecording: true,
  maxSentenceSymbols: 40,
  quickPhrasesEnabled: true,
  quickPhrases: DEFAULT_QUICK_PHRASES,
};

export type BoardSettingsRow = {
  crianca_id: string;
  settings: BoardSettings;
  version: number;
  updated_at: string;
};

export type CustomSymbol = {
  id: string;
  crianca_id: string;
  created_by: string | null;
  label: string;
  speech_text: string;
  categories: string[];
  arasaac_id: number | null;
  image_path: string | null;
  source: "arasaac" | "personalizado";
  hidden: boolean;
  version: number;
  created_at: string;
  updated_at: string;
};

export type CatalogOverride = {
  crianca_id: string;
  symbol_id: string;
  arasaac_id: number;
  updated_at: string;
  reviewed_by: string | null;
};

export type PatientBoard = {
  settings: BoardSettings;
  settingsVersion: number;
  symbols: CustomSymbol[];
  overrides: CatalogOverride[];
};

function normalizeQuickPhrases(value: unknown): BoardQuickPhrase[] {
  if (!Array.isArray(value)) return DEFAULT_QUICK_PHRASES;
  const items: BoardQuickPhrase[] = [];
  const ids = new Set<string>();
  for (const phrase of value) {
    if (!phrase || typeof phrase !== "object" || typeof phrase.id !== "string" ||
        !/^[a-z0-9_-]{1,80}$/i.test(phrase.id) || ids.has(phrase.id) ||
        typeof phrase.label !== "string" || typeof phrase.text !== "string") continue;
    const label = phrase.label.trim().slice(0, 80);
    const text = phrase.text.trim().slice(0, 150);
    if (!label || !text) continue;
    items.push({ id: phrase.id, label, text });
    ids.add(phrase.id);
    if (items.length === MAX_QUICK_PHRASES) break;
  }
  return items;
}

export function normalizeBoardSettings(value: Partial<BoardSettings>): BoardSettings {
  const source = value && typeof value === "object" ? value : {};
  const strings = (list: unknown, limit: number): string[] =>
    Array.isArray(list)
      ? [...new Set(list.filter((item): item is string => typeof item === "string" && !!item && item.length <= 120))].slice(0, limit)
      : [];
  const integer = (n: unknown, min: number, max: number, fallback: number) =>
    typeof n === "number" && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  const option = <T extends string>(input: unknown, list: readonly T[], fallback: T): T =>
    list.find((item) => input === item) ?? fallback;
  const order = source.symbolOrder && typeof source.symbolOrder === "object" && !Array.isArray(source.symbolOrder)
    ? Object.fromEntries(Object.entries(source.symbolOrder).filter(([k]) => !(k in Object.prototype)).slice(0, 512).map(([key, ids]) => [key.slice(0, 120), strings(ids, 512)]))
    : {};
  const categoryImages = source.categoryImages && typeof source.categoryImages === "object" && !Array.isArray(source.categoryImages)
    ? Object.fromEntries(Object.entries(source.categoryImages)
      .filter(([key, id]) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key) && key.length <= 80 && isArasaacId(id))
      .slice(0, 512))
    : {};
  const entries = (value: unknown) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value).filter(([key]) => key.length > 0 && key.length <= 120 && !(key in Object.prototype)).slice(0, 512) : [];
  const map = (value: unknown, max = 80) => Object.fromEntries(entries(value)
    .filter(([, v]) => typeof v === "string").map(([k, v]) => [k, String(v).trim().slice(0, max)]));
  const folders = map(source.folders);
  for (const name of Object.keys(folders)) {
    const seen = new Set<string>();
    let parent = name;
    while (parent && Object.hasOwn(folders, parent)) {
      if (seen.has(parent)) { folders[name] = ""; break; }
      seen.add(parent);
      parent = folders[parent];
    }
  }
  return {
    coreHome: source.coreHome !== false,
    volume: typeof source.volume === "number" && source.volume >= 0 && source.volume <= 1 ? source.volume : 1,
    contextMode: option(source.contextMode, ["automatic", "manual", "off"], source.coreHome !== false ? "automatic" : "manual"),
    memberships: Object.fromEntries(entries(source.memberships).map(([k,v]) => [k, strings(v, 100)])),
    contexts: Object.fromEntries(entries(source.contexts).map(([k,v]) => [k, strings(v, 100)])),
    folders, labels: map(source.labels), speech: map(source.speech, 150),
    colors: Object.fromEntries(Object.entries(map(source.colors)).filter(([,v]) => /^#[a-f0-9]{6}$/i.test(v))),
    hidden: strings(source.hidden, 1024), activities: strings(source.activities, 32),
    repeatDelay: integer(source.repeatDelay, 0, 1500, 0),
    columns: integer(source.columns, 2, 8, DEFAULT_BOARD_SETTINGS.columns),
    cardSize: option(source.cardSize, ["compact", "regular", "large"], DEFAULT_BOARD_SETTINGS.cardSize),
    imageSize: option(source.imageSize, ["small", "regular", "large"], "regular"),
    labelSize: option(source.labelSize, ["regular", "large", "extra"], "regular"),
    spacing: option(source.spacing, ["compact", "regular", "loose"], DEFAULT_BOARD_SETTINGS.spacing),
    contrast: source.contrast === true,
    pageSize: integer(source.pageSize, 4, 64, DEFAULT_BOARD_SETTINGS.pageSize),
    categoryPageSize: integer(source.categoryPageSize, 1, 48, DEFAULT_BOARD_SETTINGS.categoryPageSize),
    enabledCategories: Array.isArray(source.enabledCategories) ? strings(source.enabledCategories, 512) : null,
    categoryOrder: strings(source.categoryOrder, 512),
    favoriteCategories: strings(source.favoriteCategories, 512),
    categoryImages,
    favorites: strings(source.favorites, 256),
    layouts:Object.fromEntries(entries(source.layouts).filter(([key])=>/^[2-8]x[0-9]{1,2}$/.test(key)).map(([key,v])=>[key,v===null?null:strings(v,512)])),
    homeSymbols: Array.isArray(source.homeSymbols) ? strings(source.homeSymbols, 512) : null,
    symbolOrder: order,
    voiceURI: option(source.voiceURI, [...LOCAL_NEURAL_VOICES.map((voice) => voice.voiceURI), ...ONLINE_VOICES.map((voice) => voice.voiceURI), "pt-BR-FranciscaNeural", "pt-BR-AntonioNeural", LOCAL_SPEECH_VOICE], DEFAULT_BOARD_VOICE),
    rate: typeof source.rate === "number" && source.rate >= 0.5 && source.rate <= 1.5 ? source.rate : 1,
    speakOnSelect: source.speakOnSelect !== false,
    scanningEnabled: source.scanningEnabled === true,
    scanIntervalMs: integer(source.scanIntervalMs, 500, 5000, DEFAULT_BOARD_SETTINGS.scanIntervalMs),
    historyRecording: source.historyRecording !== false,
    maxSentenceSymbols: integer(
      source.maxSentenceSymbols, MIN_SENTENCE_SYMBOLS, MAX_SENTENCE_SYMBOLS, DEFAULT_BOARD_SETTINGS.maxSentenceSymbols,
    ),
    quickPhrasesEnabled: source.quickPhrasesEnabled !== false,
    quickPhrases: normalizeQuickPhrases(source.quickPhrases),
  };
}

export function changeLayout(previous:BoardSettings,next:BoardSettings):BoardSettings {
 const key=(d:BoardSettings)=>d.columns+"x"+d.pageSize;
 if(key(previous)===key(next))return next;
 const layouts={...previous.layouts,[key(previous)]:previous.homeSymbols};
 return {...next,layouts,homeSymbols:Object.hasOwn(layouts,key(next))?layouts[key(next)]:previous.homeSymbols};
}
