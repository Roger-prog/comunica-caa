import { useEffect, useReducer, type SetStateAction } from "react";
import type { Pictogram } from "../data/pictograms";

type View =
  | "home"
  | "essential"
  | "needs"
  | "categories"
  | "health"
  | "favorites"
  | "custom"
  | "quick"
  | "keyboard"
  | "context";
export type BoardPage = {
  view: View;
  category: string;
  query: string;
  page: number;
  folders?: string[];
};
export const INITIAL_PAGE: BoardPage = {
  view: "home",
  category: "",
  query: "",
  page: 0,
};
const empty = () => ({
  navigation: [INITIAL_PAGE],
  sentence: [] as Pictogram[],
  undo: [] as Pictogram[][],
  typed: "",
});
type Draft = ReturnType<typeof empty>;
type Session = { main: Draft; model: Draft | null };
type Action =
  | { type: "forget" | "model" | "undo" }
  | { type: "sentence"; value: SetStateAction<Pictogram[]> }
  | { type: "navigation"; value: SetStateAction<BoardPage[]> }
  | { type: "typed"; value: string };
const memory = new Map<string, Draft>();
if (typeof window !== "undefined")
  window.addEventListener("comunica:forget", () => memory.clear());

function reduce(session: Session, action: Action): Session {
  const draft = session.model ?? session.main;
  let next: Draft;
  switch (action.type) {
    case "forget":
      return { main: empty(), model: null };
    case "model":
      return { ...session, model: session.model ? null : empty() };
    case "undo":
      next = {
        ...draft,
        sentence: draft.undo.at(-1) ?? draft.sentence,
        undo: draft.undo.slice(0, -1),
      };
      break;
    case "typed":
      next = { ...draft, typed: action.value };
      break;
    case "navigation":
      next = {
        ...draft,
        navigation: (typeof action.value === "function"
          ? action.value(draft.navigation)
          : action.value
        ).slice(-64),
      };
      break;
    case "sentence":
      next = {
        ...draft,
        sentence:
          typeof action.value === "function"
            ? action.value(draft.sentence)
            : action.value,
        undo: [...draft.undo.slice(-39), draft.sentence],
      };
      break;
  }
  return session.model
    ? { ...session, model: next }
    : { ...session, main: next };
}
export function useBoardSession(key?: string) {
  const [session, dispatch] = useReducer(reduce, key, (k) => ({
    main: (k && memory.get(k)) || empty(),
    model: null,
  }));
  useEffect(() => {
    if (key) memory.set(key, session.main);
  }, [key, session.main]);
  useEffect(() => {
    const forget = () => dispatch({ type: "forget" });
    window.addEventListener("comunica:forget", forget);
    return () => window.removeEventListener("comunica:forget", forget);
  }, []);
  return {
    ...(session.model ?? session.main),
    modeling: !!session.model,
    dispatch,
    setSentence: (value: SetStateAction<Pictogram[]>) =>
      dispatch({ type: "sentence", value }),
    setNavigation: (value: SetStateAction<BoardPage[]>) =>
      dispatch({ type: "navigation", value }),
  };
}
