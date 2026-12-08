import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, FolderOpen, Check, LockKeyhole,
  MessageCircle, Plus, Pointer, Search, Square, Star, Trash2, Volume2, X,
} from "lucide-react";
import {
  CATALOG_CATEGORIES,
  CATALOG_PICTOGRAMS,
  ESSENTIAL_PICTOGRAM_IDS,
  HEALTH_CATEGORIES,
  DIGO_HOME_IDS,
  homeCatalog,
  getBoardCategoryOptions,
  NEEDS_PICTOGRAM_IDS,
  getPictogramSpeech,
  searchPictograms,
  toCategoryId,
  type Pictogram,
} from "../data/pictograms";
import { hasBundledSpeech } from "../data/bundledSpeech";
import { composeSentence, nextWords } from "../lib/sentenceLanguage";
import boardControlPhrases from "../data/board-control-phrases.json";
import type { useSpeech } from "../hooks/useSpeech";
import { useBoardScanning } from "../hooks/useBoardScanning";
import { DEFAULT_BOARD_SETTINGS, type BoardQuickPhrase, type BoardSettings } from "../lib/patientBoardModel";
import { PictogramPicture } from "./PictogramPicture";
import { SpeechFeedback } from "./SpeechFeedback";
import { LibrasPanel } from "./LibrasPanel";
import { DigoControlPicture, OopsPictogram, PagePictogram, type DigoControlName } from "./ControlPictograms";
import { CategoryPicture } from "./CategoryPicture";

import { vocabulary, coreIds, homeIdsFor, destinations, categoryWords, grammarClass, tones } from "../data/coreVocabulary";
import { useBoardSession, INITIAL_PAGE, type BoardPage } from "./boardSession";
import { BoardKeyboard } from "./BoardKeyboard";
import "./communication.css";

interface CommunicationBoardProps {
  continuityKey?: string;
  onSavePhrase?: (text:string)=>Promise<void>;
  onSelect: (pictogram: Pictogram) => void;
  onPlayback: (message: string) => void;
  speech: ReturnType<typeof useSpeech>;
  voiceURI: string;
  rate: number;
  largeCards: boolean;
  isChildMode?: boolean;
  onUnlockRequest?: () => void;
  onStartCommunication?: () => void;
  modePending?: boolean;
  testMode?: boolean;
  catalog?: readonly Pictogram[];
  settings?: BoardSettings;
  initialView?: "quick" | "favorites";
}

const VIEWS = [
  ["home", "Início"], ["essential", "Vocabulário essencial", "Essencial"], ["needs", "Necessidades"],
  ["categories", "Categorias"], ["health", "Saúde"], ["favorites", "Favoritos"],
  ["custom", "Meus símbolos"], ["quick", "Frases rápidas"],
] as const;
type View = typeof VIEWS[number][0];
const HINT_PHRASE = boardControlPhrases.categoryHint.text;

/** Cores fortes e bem diferentes entre si: a criança reconhece a área pela cor, sem precisar ler. */
const PALETTE = [
  { bg: "#f2b705", ink: "#2b2100" }, { bg: "#2fa84f", ink: "#111111" }, { bg: "#ef6a2f", ink: "#111111" },
  { bg: "#2f80d8", ink: "#111111" }, { bg: "#8b57c6", ink: "#ffffff" }, { bg: "#e04d7c", ink: "#111111" },
  { bg: "#12a39a", ink: "#111111" }, { bg: "#995f35", ink: "#ffffff" },
] as const;

const VIEW_STYLE: Record<View, { bg: string; ink: string; art?: DigoControlName; categoryId?: string }> = {
  home: { bg: "#badcff", ink: "#172c42", art: "inicio" },
  essential: { bg: "#b9e8cb", ink: "#172c42", art: "essencial" },
  needs: { bg: "#ffd1a5", ink: "#172c42", categoryId: "necessidades" },
  categories: { bg: "#dfccff", ink: "#172c42", art: "categorias" },
  health: { bg: "#f8c8de", ink: "#172c42", categoryId: "saude" },
  favorites: { bg: "#ffe39b", ink: "#172c42", art: "favoritos" },
  custom: { bg: "#c6e9e1", ink: "#172c42", categoryId: "objetos-pessoais" },
  quick: { bg: "#badcff", ink: "#172c42", art: "frases-rapidas" },
};

function categoryPalette(label: string) {
  const index = CATALOG_CATEGORIES.indexOf(label);
  if (index >= 0) return PALETTE[index % PALETTE.length];
  let hash = 0;
  for (const char of label) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

function colorVars(color: { bg: string; ink: string }) {
  return { "--c": color.bg, "--ink": color.ink } as CSSProperties;
}

function orderedByIds(items: readonly Pictogram[], ids: readonly string[]) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return ids.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
}

export function CommunicationBoard(props:CommunicationBoardProps) {
  return <BoardSurface key={props.continuityKey} {...props} />;
}

function BoardSurface({
  onSelect, onPlayback, speech, voiceURI, rate, largeCards, isChildMode = false,
  onStartCommunication, modePending, testMode = false,
  onUnlockRequest, continuityKey, onSavePhrase, initialView, catalog: base = CATALOG_PICTOGRAMS, settings = DEFAULT_BOARD_SETTINGS,
}: CommunicationBoardProps) {
  const {navigation,setNavigation,sentence,setSentence,typed,undo,modeling,dispatch}=useBoardSession(continuityKey);
  const [editing,setEditing]=useState<number|null>(null);
  const [searchOpen,setSearchOpen]=useState(false);
  const [highlight,setHighlight]=useState("");
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState("");
  const lastTap=useRef({id:"",time:0});
  const full=base.some(item=>item.id==="querer");
  const catalog=useMemo(()=>full?vocabulary(base,settings):base,[base,settings,full]);
  const hidden=useMemo(()=>new Set([...settings.hidden,...catalog.filter(item=>item.hidden).map(item=>item.id)]),[settings.hidden,catalog]);
  const volume=settings.volume===1?{}:{volume:settings.volume};
  const pendingContext=sentence.length ? destinations(sentence.at(-1)!,settings) : [];
  useEffect(()=>{
    if(!highlight)return;
    const timer=window.setTimeout(()=>setHighlight(""),4500);
    return ()=>window.clearTimeout(timer);
  },[highlight]);
  useEffect(()=>{setEditing(null);setNotice("");setLimitReached(false)},[modeling]);
  useEffect(()=>{if(isChildMode)setSearchOpen(false)},[isChildMode]);
  const { view: selectedView, category: selectedCategory, query, page } = navigation.at(-1)!;
  const view = selectedView === "quick" && !settings.quickPhrasesEnabled ? "home" : selectedView;
  useEffect(() => {
    // A shortcut asks for a specific area, so it wins over the area left open before.
    if (initialView && view !== initialView)
      setNavigation([{ view: initialView, category: "", query: "", page: 0 }]);
  }, [initialView]);
  const categoryMenuId = useId();
  const categoryHeadingId = useId();
  const composerHeadingId = useId();
  const symbolSearchId = useId();
  const favoriteDescriptionId = useId();
  const scanInstructionsId = useId();
  const boardRef = useRef<HTMLDivElement>(null);
  const boardTop = useRef<HTMLDivElement>(null);
  const cardsSection = useRef<HTMLElement>(null);
  const categoriesButton = useRef<HTMLButtonElement>(null);
  const [quiet, setQuiet] = useState(false);
  const slots = useRef<HTMLDivElement>(null);

  const [showHint, setShowHint] = useState(false);
  const [lastSelected, setLastSelected] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const [oopsFlash, setOopsFlash] = useState(false);
  const oopsTimer = useRef<number>(0);
  const composerHeading = useRef<HTMLHeadingElement>(null);
  const categoryHeading = useRef<HTMLHeadingElement>(null);
  const activeQuery = isChildMode && !searchOpen ? "" : query.trim();
  const usingCategory = view === "categories" || view === "health" || view === "context";
  const inCategoryArea = !activeQuery && usingCategory;
  const showingQuick = !activeQuery && view === "quick" && settings.quickPhrasesEnabled;
  const healthMenu=view==="health";
  const homeItems=useMemo(()=>orderedByIds(homeCatalog(catalog),homeIdsFor(settings)),[catalog,settings]);
  const categoryChoices = useMemo(() => {
    const available = (healthMenu ? HEALTH_CATEGORIES : [...new Set([...getBoardCategoryOptions(catalog).map(({ label }) => label),...Object.keys(settings.folders)])]).filter((label) =>
      (healthMenu || !HEALTH_CATEGORIES.some((health) => health === label)) &&
      (settings.enabledCategories === null || settings.enabledCategories.includes(toCategoryId(label))));
    const preferred = new Set(settings.categoryOrder);
    const byId = new Map(available.map((label) => [toCategoryId(label), label]));
    return [
      ...[...preferred].flatMap((id) => byId.has(id) ? [byId.get(id)!] : []),
      ...available.filter((label) => !preferred.has(toCategoryId(label))),
    ];
  }, [catalog, settings.categoryOrder, settings.enabledCategories, settings.folders, healthMenu]);

  const category = selectedCategory;
  const choices = view==="context" ? navigation.at(-1)!.folders ?? [] : categoryChoices.filter(label=>!settings.folders[label]);
  const children = categoryChoices.filter(label=>category && settings.folders[label]===category);

  const results = useMemo(() => {
    if (activeQuery) return searchPictograms(catalog.filter(item=>!hidden.has(item.id)), activeQuery).sort((a, b) => {
      const priority = (item: Pictogram) =>
        Number(settings.favorites.includes(item.id)) * 2 + Number(item.source === "custom");
      return priority(b) - priority(a);
    });
    if (view === "home") {
      return homeItems;
    }
    if (view === "essential") return orderedByIds(catalog, full ? coreIds : ESSENTIAL_PICTOGRAM_IDS);
    if (view === "needs") return orderedByIds(catalog, NEEDS_PICTOGRAM_IDS);
    if (view === "favorites") return orderedByIds(catalog, settings.favorites);
    if (view === "custom") return catalog.filter((item) => item.source === "custom");
    if (!category) return [];
    return categoryWords(catalog,category,settings);
  }, [activeQuery,catalog,category,settings,view,hidden,full,homeItems]);

  const showingGroups = inCategoryArea && !category;
  const standardHome = full && view === "home" && !activeQuery && settings.homeSymbols === null;
  const resultCount = showingGroups ? choices.length : showingQuick ? settings.quickPhrases.length : results.length;
  const pageSize = showingGroups ? settings.categoryPageSize : settings.pageSize;
  const pageCount = Math.max(1, Math.ceil(resultCount / pageSize));
  const visiblePage = Math.min(page, pageCount - 1);
  const pageStart = visiblePage * pageSize;
  const pageEnd = pageStart + pageSize;
  const visible = useMemo(() => results.slice(pageStart, pageEnd), [results, pageStart, pageEnd]);
  const scan = useBoardScanning(boardRef, settings.scanningEnabled, settings.scanIntervalMs,
    JSON.stringify([view, category, activeQuery, visiblePage, isChildMode]));
  const duplicateLabels = useMemo(() => {
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    for (const item of results) {
      if (seen.has(item.label)) duplicates.add(item.label);
      seen.add(item.label);
    }
    return duplicates;
  }, [results]);
  useEffect(() => {
    if (slots.current && lastSelected) slots.current.scrollTop = slots.current.scrollHeight;
  }, [sentence, lastSelected]);

  const spokenWords = useMemo(() => full ? composeSentence(sentence, settings) : sentence.map(getPictogramSpeech), [sentence,full,settings]);
  const suggestions = useMemo(() => {
    const items = nextWords(sentence, catalog, settings);
    // The standard Digo home must never be populated with unrelated fallback art.
    const digoHome = view === "home" && !activeQuery && settings.homeSymbols === null;
    return digoHome ? items.filter((item) => DIGO_HOME_IDS.includes(item.id)) : items;
  }, [sentence, catalog, settings, view, activeQuery]);
  const canPrepare = sentence.every((item) => !item.privateSpeech) && spokenWords.every(hasBundledSpeech);
  const { prefetch, prepareSentence } = speech;

  useEffect(() => {
    const board = boardRef.current;
    const top = boardTop.current;
    if (!board || !top || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      board.style.setProperty("--kid-composer-height", `${top.offsetHeight}px`);
    });
    observer.observe(top);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const safeWords = visible.filter((item) => !hidden.has(item.id) && !item.privateSpeech && !item.navigationCategory)
      .map(getPictogramSpeech).filter(hasBundledSpeech);
    if (safeWords.length) return prefetch(safeWords, { voiceURI, rate, offlineOnly: true });
  }, [visible, prefetch, voiceURI, rate, hidden]);

  useEffect(() => {
    if (!spokenWords.length || !canPrepare) return;
    return prepareSentence(spokenWords, { voiceURI, rate });
  }, [spokenWords, canPrepare, prepareSentence, voiceURI, rate]);

  function updatePage(changes: Partial<BoardPage>) {
    setNavigation((current) => [...current.slice(0, -1), { ...current.at(-1)!, ...changes }]);
  }

  function open(next: BoardPage["view"], nextCategory = "", folders?:string[], page=0) {
    setNavigation((current) => [...current, { ...INITIAL_PAGE, view: next, category: nextCategory, folders, page }]);
    if (!scan.running) requestAnimationFrame(() => categoryHeading.current?.focus());
  }

  function suggest(folders:string[]) {
    const enabled=folders.filter(label=>settings.enabledCategories===null || settings.enabledCategories.includes(toCategoryId(label)));
    if(enabled.length===1) open("categories",enabled[0]);
    else if(enabled.length) open("context","",enabled);
  }
  function locate(item:Pictogram) {
    const label=item.category;
    const index=categoryWords(catalog,label,settings).findIndex(word=>word.id===item.id);
    open("categories",label,undefined,Math.max(0,Math.floor(index/settings.pageSize)));
    setHighlight(item.id);
    requestAnimationFrame(()=>cardsSection.current?.querySelector<HTMLButtonElement>('[data-found="true"]')?.focus());
  }
  function openCategories() {
    const parent = navigation.findIndex((item) => item.view === "categories" && !item.category);
    if (parent >= 0) {
      setNavigation((current) => [...current.slice(0, parent), { ...current[parent], query: "" }]);
      if (!scan.running) requestAnimationFrame(() => categoryHeading.current?.focus());
    } else open("categories");
  }

  function changePage(next: number) {
    updatePage({ page: next });
    if (!scan.running) requestAnimationFrame(() => {
      const first = cardsSection.current?.querySelector<HTMLButtonElement>('button[data-scan-target="card"]:enabled');
      cardsSection.current?.scrollIntoView?.({ block: "start" });
      (first ?? categoryHeading.current)?.focus({ preventScroll: true });
    });
  }

  function goBack() {
    if (navigation.length > 1) {
      setNavigation((current) => current.slice(0, -1));
      if (!scan.running) requestAnimationFrame(() => {
        const categoryCard = category && cardsSection.current?.querySelector<HTMLButtonElement>(
          `button[data-category-id="${toCategoryId(category)}"]`,
        );
        if (categoryCard) categoryCard.focus();
        else if (view === "categories" && categoriesButton.current) categoriesButton.current.focus();
        else categoryHeading.current?.focus();
      });
    } else if (activeQuery) {
      updatePage({ query: "", page: 0 });
    } else if (visiblePage > 0) {
      changePage(visiblePage - 1);
    }
  }

  function playMessage(segments: readonly string[],privateText=false) {
    const text = segments.join(" ");
    let started = false;
    speech.speak(text, {
      voiceURI, rate, ...volume, segments, offlineOnly: true,
      onStart: () => {
        if (privateText || started || modeling || testMode || !boardRef.current) return;
        started = true;
        onPlayback(text);
      },
    });
  }

  function select(pictogram: Pictogram, quickPhrase = false) {
    if (pictogram.navigationCategory) {
      open("categories", pictogram.navigationCategory);
      return false;
    }
    const now=Date.now();
    if(settings.repeatDelay && now-lastTap.current.time<settings.repeatDelay && lastTap.current.id===pictogram.id)return false;
    lastTap.current={id:pictogram.id,time:now};
    if (sentence.length >= settings.maxSentenceSymbols) {
      setLimitReached(true);
      return false;
    }
    setNotice("");setEditing(null);
    if (!quickPhrase && settings.speakOnSelect) {
      speech.speak(getPictogramSpeech(pictogram), { voiceURI, rate, ...volume, offlineOnly: true });
    }
    setSentence((current) => current.length < settings.maxSentenceSymbols ? [...current, pictogram] : current);
    setLastSelected(pictogram.id);
    if (!quickPhrase && !testMode && !modeling) onSelect(pictogram);
    if(modeling)setHighlight(pictogram.id);
    if(full && !quickPhrase && settings.contextMode==="automatic") suggest(destinations(pictogram,settings));
    return true;
  }

  function phraseSymbol(phrase: BoardQuickPhrase): Pictogram {
    return {
      id: "phrase-" + phrase.id, label: phrase.label, spokenText: phrase.text,
      symbol: "", category: "Frases rápidas", color: "#f4effb", privateSpeech: true,
    };
  }

  function remove(index: number) {
    setEditing(null);
    speech.stop();
    setSentence((current) => current.filter((_, position) => position !== index));
    setLastSelected(null);
    setLimitReached(false);
    if (sentence.length === 1 || document.activeElement?.classList.contains("kid-slot-remove")) {
      composerHeading.current?.focus();
    }
  }

  /** Limpa toda a frase imediatamente, sem exibir confirmação. */
  function clearSentence() {
    speech.stop();
    setSentence([]);
    setLastSelected(null);
    setLimitReached(false);
    composerHeading.current?.focus();
  }

  function playSentence() {
    if (sentence.length && speech.supported) {
      setShowHint(false);
      playMessage(spokenWords,sentence.some(i=>i.id==="phrase-typed"));
    }
  }

  useEffect(() => () => window.clearTimeout(oopsTimer.current), []);

  /** "Ops": desfaz somente a última figura escolhida. */
  function oops() {
    if (!sentence.length) return;
    remove(sentence.length - 1);
    setOopsFlash(true);
    window.clearTimeout(oopsTimer.current);
    oopsTimer.current = window.setTimeout(() => setOopsFlash(false), 600);
  }

  const cardSize = isChildMode || largeCards ? "large" : settings.cardSize;
  const denseHome = standardHome && settings.columns === 7 && settings.pageSize === 49 && settings.cardSize === "compact" && !largeCards;
  const boardStyle = {
    "--aac-rows":Math.ceil(settings.pageSize/settings.columns),
    "--aac-image":{small:"3rem",regular:"4.3rem",large:"6.5rem"}[settings.imageSize],
    "--digo-image":{small:"3.5rem",regular:"6rem",large:"7.5rem"}[settings.imageSize],
    "--board-cols": settings.columns,
    "--board-mobile-cols": Math.min(settings.columns, 2),
    "--board-gap": { compact: "0.5rem", regular: "0.75rem", loose: "1.25rem" }[settings.spacing],
  } as CSSProperties;
  const sectionTitle = activeQuery ? "Resultados da busca" : view==="context" ? "Sugestões" : view==="keyboard" ? "Teclado" :
    category || VIEWS.find(([key]) => key === view)?.[1];
  const imageSize = isChildMode && settings.imageSize !== "large" ? "regular" : settings.imageSize;

  const labelSize = isChildMode && settings.labelSize === "regular" ? "large" : settings.labelSize;
  const canGoBack = navigation.length > 1 || Boolean(activeQuery) || visiblePage > 0;
  const secondaryViews = VIEWS.filter(([key]) => key !== "categories" && (key !== "quick" || settings.quickPhrasesEnabled));

  return (
    <div ref={boardRef} data-aac="" data-home-matrix={denseHome || undefined} data-card-size={cardSize} data-quiet={quiet} className={settings.contrast ? "board-contrast kid-board rounded-3xl bg-stone-200 p-2 text-black" : "kid-board"}
      style={boardStyle}>
      <div ref={boardTop} className="kid-top">
        {testMode && <p role="status" className="mb-2 rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm font-semibold text-brand-700">
          Modo de teste ativo. As interações realizadas neste modo não serão contabilizadas como utilização real do paciente.
        </p>}
        <section className={"kid-strip" + (sentence.length === 0 ? " kid-strip-empty" : "") + (oopsFlash ? " kid-oops" : "")}
          aria-labelledby={composerHeadingId}>
          <h2 ref={composerHeading} id={composerHeadingId} tabIndex={-1} className="sr-only">O que vamos comunicar?</h2>
          <div className="kid-strip-row">
            <div ref={slots} className="kid-slots" role="group" aria-label="Símbolos da frase"
              tabIndex={sentence.length > 0 ? 0 : undefined}>
              {sentence.length === 0 && <>
                <Pointer size={36} className="text-stone-400" aria-hidden="true" />
                <p className={isChildMode ? "sr-only" : "px-1 text-base text-stone-600"}>Toque em um símbolo.</p>
              </>}
              {sentence.map((item, index) => (
                <span key={item.id + "-" + index} className="kid-slot"
                  data-found={highlight===item.id} data-kind={destinations(item,settings).length?"context":"word"}
                  style={colorVars({bg:settings.colors[item.id] ?? settings.colors["class-"+grammarClass(item)] ?? tones[grammarClass(item)],ink:"#251c36"})}>
                  <button type="button" className="aac-token" aria-label={"Editar "+item.label+" na posição "+(index+1)} aria-expanded={editing===index} onClick={()=>setEditing(editing===index?null:index)}>
                    <PictogramPicture item={item} size="small" compact plain />
                    <span className="kid-slot-label">{item.label}</span>
                  </button>
                  {!isChildMode && <button type="button" data-scan-target="control" aria-label={"Remover " + item.label + " da posição " + (index + 1)}
                    onClick={() => remove(index)} className="kid-slot-remove">
                    <X size={16} aria-hidden="true" />
                  </button>}
                </span>
              ))}
            </div>
            <div className="kid-strip-actions">
              <button type="button" data-scan-target="control" className="kid-play" disabled={!sentence.length || !speech.supported}
                onClick={playSentence}>
                <DigoControlPicture name="ouvir-frase" /> <span>Ouvir frase</span>
              </button>
              {speech.speaking && <button type="button" data-scan-target="control" className="board-control kid-stop" aria-label="Parar áudio" onClick={speech.stop}>
                <Square size={15} aria-hidden="true" /> <span>Parar áudio</span>
              </button>}
              <button type="button" data-scan-target="control" className="board-control"
                disabled={!sentence.length} onClick={oops} aria-label="Ops, remover último">
                <OopsPictogram className="digo-control-art" /> Ops
              </button>
              {!!undo.length && <button type="button" data-scan-target="control" className="board-control"
                onClick={()=>{speech.stop();dispatch({type:"undo"});setLastSelected(null);composerHeading.current?.focus()}}>Desfazer</button>}
            </div>
          </div>
          {sentence.length>0 && <div className="aac-tools">
            <output className="aac-message" aria-label="Frase completa">{spokenWords.length === 1 ? <><span className="sr-only">Frase: </span>{spokenWords[0]}</> : spokenWords.join(" ")}</output>
            {onSavePhrase && !modeling && settings.quickPhrasesEnabled && <button type="button" disabled={saving} onClick={async()=>{
              const text=spokenWords.join(" ");
              if(text.length>150){setNotice("Para salvar, use até 150 caracteres.");return}
              if(settings.quickPhrases.some(phrase=>phrase.text===text)){setNotice("Esta frase já está em Frases rápidas.");return}
              setSaving(true);
              try {await onSavePhrase(text);setNotice("Salva em Frases rápidas.")}
              catch {setNotice("Não foi possível salvar. Confira a conexão, a permissão e o espaço nas frases rápidas.")}
              finally {setSaving(false)}
            }}>Salvar frase</button>}
          </div>}
          {notice && <p role="status">{notice}</p>}
          {editing!==null && sentence[editing] && <div className="aac-tools">
            {([-1,1] as const).map(delta=><button key={delta} type="button" disabled={!sentence[editing+delta]} onClick={()=>{
              const next=[...sentence];next.splice(editing,1);next.splice(editing+delta,0,sentence[editing]);
              speech.stop();setSentence(next);setEditing(editing+delta);
            }}>{delta<0?<><ArrowLeft/>Mover antes</>:<>Mover depois<ArrowRight/></>}</button>)}
            <button type="button" disabled={!speech.supported} onClick={()=>speech.speak(getPictogramSpeech(sentence[editing]),{voiceURI,rate,...volume,offlineOnly:true})}>Ouvir palavra</button>
            <button type="button" onClick={()=>remove(editing)}>Retirar palavra</button>
            <button type="button" onClick={()=>setEditing(null)}>Fechar</button>
          </div>}
          <span className="sr-only" role="status">{sentence.length} {sentence.length === 1 ? "símbolo" : "símbolos"} na frase.</span>
          {showHint && <div className="mt-2 flex items-center justify-between gap-2 rounded-2xl bg-brand-50 p-2">
            <p className="text-base font-semibold">{HINT_PHRASE}</p>
            <button type="button" className="board-control" aria-label="Ocultar frase de dica"
              onClick={() => { setShowHint(false); composerHeading.current?.focus(); }}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>}
          {limitReached && <p role="status" className="mt-2 text-sm text-brand-700">
            A frase tem o limite de {settings.maxSentenceSymbols} símbolos. Remova um para continuar.
          </p>}
          {!speech.supported && <p className="mt-2 text-sm text-stone-600">
            A leitura em voz alta está indisponível. Os símbolos continuam acessíveis.
          </p>}
          <SpeechFeedback speech={speech} compact />

        </section>
      </div>


      <div role="group" className="aac-tools digo-board-nav" aria-label="Navegar na prancha">
        {(!isChildMode || searchOpen) && <>
        <div className="relative min-w-28 grow basis-0 sm:max-w-80">
          <Search size={18} aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
          <label htmlFor={symbolSearchId} className="sr-only">Buscar símbolo</label>
          <input id={symbolSearchId} type="search" className="input-field min-h-11 py-1 pl-9"
            placeholder="Buscar em toda a prancha…" value={query}
            onChange={(event) => updatePage({ query: event.target.value, page: 0 })} />
        </div>
        </>}
        {isChildMode && <button type="button" aria-expanded={searchOpen} onClick={()=>{setSearchOpen(!searchOpen);updatePage({query:"",page:0})}}><Search/>Buscar</button>}
        <button type="button" aria-label="Prancha inicial" aria-current={view==="home"&&!activeQuery?"page":undefined} onClick={()=>setNavigation([INITIAL_PAGE])}><DigoControlPicture name="inicio" />Início</button>
        {<button ref={categoriesButton} type="button" onClick={openCategories}><DigoControlPicture name="categorias" />Categorias</button>}
        {!showingGroups && <>
          <button type="button" onClick={()=>open("essential")}><DigoControlPicture name="essencial" />Essencial</button>
          <button type="button" onClick={()=>open("favorites")}><DigoControlPicture name="favoritos" />Favoritos</button>
          {settings.quickPhrasesEnabled && <button type="button" onClick={()=>open("quick")}><DigoControlPicture name="frases-rapidas" />Frases rápidas</button>}
        </>}
        <button type="button" onClick={()=>open("keyboard")}><DigoControlPicture name="teclado" />Teclado</button>
        {settings.contextMode!=="off" && !!pendingContext.length && <button type="button" onClick={()=>suggest(pendingContext)}>Sugestões</button>}
        <a className="aac-more" aria-label={isChildMode?"Mais opções":"Mais opções, incluindo Libras e Modo Comunicação"} href={"#"+categoryMenuId+"-tools"}>Mais opções</a>
      </div>
      {suggestions.length > 0 && <section aria-label="Palavras sugeridas" className="aac-suggestions">
        <h2 className="text-sm font-bold">Você pode continuar com</h2>
        <div className="aac-suggestion-list">{suggestions.map(item => <button key={item.id} type="button" className="board-control" onClick={() => select(item)} aria-label={`Sugerir ${item.label}`}>
          <PictogramPicture item={item} compact plain /><span>{item.label}</span>
        </button>)}</div>
      </section>}
      {modeling && <div className="aac-tools aac-model"><strong role="status">Modelagem · A frase original está guardada.</strong>
        {settings.activities.map(id=>{const item=catalog.find(word=>word.id===id);return item&&!hidden.has(id)?<button key={id} type="button" onClick={()=>locate(item)}>Destacar {item.label}</button>:null})}
      </div>}

      {settings.scanningEnabled && <div role="group" aria-label="Varredura da prancha" className="flex flex-wrap items-center gap-2">
        <button type="button" data-scan-command="toggle" data-scan-target={scan.running ? "control" : undefined}
          className="board-control" aria-describedby={scanInstructionsId} onClick={scan.running ? scan.pause : scan.start}>
          {scan.running ? "Pausar varredura" : "Iniciar varredura"}
        </button>
        {scan.running && <button type="button" data-scan-command="restart" data-scan-target="control"
          className="board-control" onClick={scan.start}>Reiniciar varredura</button>}
        <p id={scanInstructionsId} className="text-sm text-stone-700">
          Use Enter ou Espaço para acionar o destaque. Use Esc ou Tab para pausar.
        </p>
        <span role="status" className="sr-only">{scan.running ? "Varredura ativa." : "Varredura pausada."}</span>
      </div>}

      <div className="kid-main">
      <div className="kid-body">
        <section ref={cardsSection} id={categoryMenuId} aria-labelledby={categoryHeadingId} className="kid-cards"
          onKeyDown={(event) => { if (inCategoryArea && event.key === "Escape") { event.preventDefault(); goBack(); } }}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 ref={categoryHeading} id={categoryHeadingId} tabIndex={-1}
              className="break-words text-xl font-bold">
              {sectionTitle}
            </h2>
          </div>

          {view==="keyboard" && !activeQuery ? <BoardKeyboard value={typed} change={value=>dispatch({type:"typed",value})}
            speak={speech.supported?()=>playMessage([typed.trim()],true):undefined}
            add={()=>{if(select(phraseSymbol({id:"typed",label:typed.trim(),text:typed.trim()}),true))dispatch({type:"typed",value:""})}}/> : <>
          <div role="group" aria-label={showingGroups ? "Paginação de categorias" : "Paginação da prancha"} className="kid-pagination" data-single={pageCount===1}>
            <span role="status" className="kid-pagination-status">Página {visiblePage + 1} de {pageCount}</span>
            {testMode && <span className="text-sm font-semibold text-brand-700">Modo de teste</span>}
            <div className="kid-pagination-actions">
              <button type="button" data-scan-target="control" className="board-control kid-pagination-btn"
                disabled={visiblePage === 0} onClick={() => changePage(visiblePage - 1)}>
                <PagePictogram direction="previous" className="kid-previous-pictogram" /> Página anterior
              </button>
              <button type="button" data-scan-target="control" className="board-control kid-pagination-btn"
                disabled={visiblePage === pageCount - 1} onClick={() => changePage(visiblePage + 1)}>
                <PagePictogram className="kid-previous-pictogram" /> Próxima página
              </button>
            </div>
          </div>

          {!activeQuery && children.length>0 && <div className="aac-tools">{children.map(label=><button key={label} type="button" onClick={()=>open("categories",label)}><CategoryPicture categoryId={toCategoryId(label)} override={settings.categoryImages[toCategoryId(label)]} catalog={catalog}/>{label}</button>)}</div>}
          {showingGroups ? (
            choices.length ? <div role="group" aria-label="Categorias disponíveis" className="kid-folders">
              <span id={favoriteDescriptionId} className="sr-only">Categoria favorita</span>
              {choices.slice(pageStart, pageEnd).map((label) => {
                const categoryId = toCategoryId(label);
                const favorite = settings.favoriteCategories.includes(categoryId);
                return <button key={label} type="button" data-scan-target="card" data-category-id={categoryId} className="kid-folder"
                  aria-describedby={favorite ? favoriteDescriptionId : undefined} style={colorVars(categoryPalette(label))}
                  onClick={() => open("categories", label)}>
                  <CategoryPicture categoryId={categoryId} override={settings.categoryImages[categoryId]} catalog={catalog} />
                  <span className="kid-category-label">{label}</span>
                  {favorite && <Star size={18} className="kid-folder-star" aria-hidden="true" />}
                </button>;
              })}
            </div> : <p role="status" className="surface p-4">Nenhuma categoria habilitada.</p>
          ) : showingQuick ? (
            settings.quickPhrases.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {settings.quickPhrases.slice(pageStart, pageEnd).map((phrase) => (
                <article className="kid-phrase" key={phrase.id}>
                  <p className="break-words px-1 text-lg font-bold">{phrase.label}</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" data-scan-target="card" className="kid-phrase-play" disabled={!speech.supported}
                      aria-label={"Ouvir: " + phrase.label}
                      onClick={() => playMessage([phrase.text])}><Volume2 size={22} aria-hidden="true" /> Ouvir</button>
                    <button type="button" data-scan-target="card" className="board-control" aria-label={"Adicionar à frase: " + phrase.label}
                      onClick={() => select(phraseSymbol(phrase), true)}><Plus size={18} aria-hidden="true" /> Adicionar</button>
                  </div>
                </article>
              ))}
            </div> : <p role="status" className="surface p-4">Nenhuma frase rápida cadastrada.</p>
          ) : visible.length ? (
            <div className="board-card-grid">
              {visible.map((item) => hidden.has(item.id) ? <span key={item.id} aria-hidden="true" className="aac-gap"/> : (
                <div className="aac-cell" key={item.id}>
                <button key={item.id} type="button" data-scan-target="card"
                  aria-label={item.navigationCategory ? "Abrir " + item.navigationCategory : (settings.speakOnSelect ? "Falar " : "Adicionar ") + item.label + (duplicateLabels.has(item.label) ? " (" + item.category + ")" : "")}
                  aria-pressed={item.navigationCategory ? undefined : lastSelected === item.id}
                  disabled={!!item.navigationCategory && settings.enabledCategories !== null && !settings.enabledCategories.includes(toCategoryId(item.navigationCategory))}
                  onClick={() => select(item)}
                  data-found={highlight===item.id} data-digo-art={item.imageUrl?.match(/^\/(pictograms\/digo|mascotes\/)/) ? true : undefined} style={colorVars({bg:settings.colors[item.id]??settings.colors["class-"+grammarClass(item)]??tones[grammarClass(item)],ink:"#251c36"})}
                  className={[
                    "kid-card relative flex min-w-0 flex-col items-center justify-center gap-1.5 p-2 transition duration-150 hover:shadow-md active:bg-purple-200 active:scale-95 active:duration-0 motion-reduce:active:scale-100",
                    { compact: "min-h-24", regular: "min-h-32", large: "min-h-36 sm:min-h-44" }[cardSize],
                    lastSelected === item.id ? "kid-card-on" : "",
                  ].join(" ")}>
                  {lastSelected === item.id && <Check size={22} strokeWidth={4} className="kid-card-check" aria-hidden="true" />}
                  <PictogramPicture item={item} size={imageSize} big plain />
                  <span style={{"--longest-word":Math.max(...item.label.split(/[\s-]/).map(word=>word.length))} as CSSProperties} className={["kid-card-label max-w-full break-words font-bold leading-snug", {
                    regular: "text-lg", large: "text-xl", extra: "text-2xl",
                  }[labelSize]].join(" ")}>{item.label}</span>
                  {(item.navigationCategory || (settings.contextMode!=="off" && destinations(item,settings).length>0)) && <FolderOpen className="aac-link" size={18} aria-hidden="true"/>}
                </button>
                {activeQuery && <button type="button" className="board-control" aria-label={"Localizar "+item.label+" em "+item.category} onClick={()=>locate(item)}><FolderOpen size={18}/>{item.category}</button>}
                </div>
              ))}
            </div>
          ) : (
            <p role="status" className="surface p-4">
              {activeQuery ? "Nenhum símbolo encontrado. Tente outra palavra."
                : "Nenhum símbolo nesta área."}
            </p>
          )}
          </>}
          {showingGroups && (view === "categories" || view==="context") && <div className="space-y-2">
            <h3 className="font-bold">Outras áreas da prancha</h3>
            <div role="group" aria-label="Áreas da prancha" className="kid-area-grid">
              {secondaryViews.map(([key, label, shortLabel]) => {
                const { art, categoryId, ...tone } = VIEW_STYLE[key];
                return <button type="button" key={key} data-scan-target="control" aria-label={label} className="kid-tab" style={colorVars(tone)} onClick={() => open(key)}>
                  {art ? <DigoControlPicture name={art} className="kid-area-picture" /> : <CategoryPicture categoryId={categoryId ?? "objetos"} catalog={catalog} />}
                  <span className="kid-category-label">{shortLabel ?? label}</span>
                </button>;
              })}
            </div>
          </div>}
          {sentence.length > 0 && !isChildMode && !showingGroups && <div className="flex justify-end">
            <button type="button" className="board-control" onClick={() => composerHeading.current?.focus()}>Voltar à frase</button>
          </div>}
        </section>
      </div>

      <aside role="group" aria-label="Controles da prancha" className="kid-dock" data-back={canGoBack} data-empty={!sentence.length}>
        <button type="button" data-scan-target="control" className="kid-dock-btn kid-page" disabled={!canGoBack} onClick={goBack}>
          <PagePictogram direction="previous" className="kid-control-pictogram" /> <span className="kid-control-label">Voltar a página</span>
        </button>
        {inCategoryArea ? (
          <button type="button" data-scan-target="control" className="kid-dock-btn kid-hint-btn" disabled={!speech.supported}
            onClick={() => { setShowHint(true); playMessage([HINT_PHRASE]); }}>
            <MessageCircle size={36} aria-hidden="true" /> <span className="kid-control-label">{HINT_PHRASE}</span>
          </button>
        ) : null}
        {isChildMode && pageCount > 1 && <span className="kid-dots" aria-hidden="true">
          {Array.from({ length: pageCount }, (_, dot) => <i key={dot} className={dot === visiblePage ? "on" : ""} />)}
        </span>}
        {isChildMode && <button type="button" data-scan-target="control" onClick={onUnlockRequest} aria-label="Sair do modo comunicação"
          className="kid-exit">
          <LockKeyhole size={20} aria-hidden="true" /> <span>Sair do modo comunicação</span>
        </button>}
      </aside>
      </div>
      <div className="aac-tools aac-secondary" tabIndex={-1} id={categoryMenuId+"-tools"}>
        <button type="button" disabled={!sentence.length} onClick={clearSentence} className="board-control"><Trash2 size={16} aria-hidden="true" /> Limpar frase</button>        <button type="button" aria-pressed={modeling} onClick={()=>{speech.stop();setLastSelected(null);setHighlight("");setShowHint(false);dispatch({type:"model"});composerHeading.current?.focus()}}>
          <BookOpen/>{modeling?"Encerrar modelagem":"Modelar"}
        </button>
        {!isChildMode && <>
        <button type="button" className="board-control" aria-pressed={quiet} onClick={() => setQuiet(!quiet)}>
          {quiet && <Check aria-hidden="true" size={18} />}Reduzir estímulos visuais
        </button>
        {onStartCommunication && <button type="button" className="board-control ml-auto"
          aria-label="Iniciar modo comunicação" disabled={modePending} onClick={onStartCommunication}>
          <LockKeyhole size={17} aria-hidden="true" /> Modo comunicação
        </button>}
        </>}
        {!isChildMode && (
          <LibrasPanel
            integrated
            selectedText={sentence.at(-1)?.label ?? ""}
            sentenceText={sentence.map((item) => getPictogramSpeech(item)).join(" ")}
          />
        )}
      </div>
    </div>
  );
}
