import { useEffect, useRef, useState } from "react";
import { Check, Snowflake, Square, Trash2, Undo2, Volume2 } from "lucide-react";
import { getArasaacImageUrl } from "../lib/arasaacPaths";
import { Link } from "react-router-dom";

const words = [
  ["Eu", "pessoas", 6632], ["quero", "acoes", 5441], ["água", "coisas", 2248],
  ["gelada", "adjetivos", null], ["por favor", "social", 8195],
] as const;

export function DemoBoard() {
  const [phrase, setPhrase] = useState<string[]>([]);
  const [missing, setMissing] = useState<number[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  const supported = !!window.speechSynthesis && !!window.SpeechSynthesisUtterance;
  const raw = phrase.join(" ").replace(/ por favor/g, ", por favor");
  const text = raw && raw[0].toUpperCase() + raw.slice(1) + ".";

  useEffect(() => () => {
    if (active.current) {
      active.current = null;
      window.speechSynthesis?.cancel();
    }
  }, []);

  function stop() {
    if (active.current) {
      active.current = null;
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  function edit(next: string[]) {
    stop();
    setError("");
    setPhrase(next);
  }

  function play() {
    if (speaking) return stop();
    const failure = "Não foi possível falar. Verifique a voz do dispositivo e tente novamente.";
    setError("");
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "pt-BR";
      active.current = utterance;
      utterance.onend = utterance.onerror = (event: Event) => {
        if (active.current !== utterance) return;
        active.current = null;
        setSpeaking(false);
        if (event.type === "error") setError(failure);
      };
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      stop();
      setError(failure);
    }
  }

  return <section id="exemplo" tabIndex={-1} className="demo-board" aria-label="Experimente a prancha">
    <h2 className="text-2xl">Monte uma frase</h2>
    <p className="mt-1 mb-4">Escolha as palavras na ordem que quiser.</p>
    <div className="demo-grid">
      {words.map(([word, group, id]) => <button type="button" key={word} disabled={phrase.length >= 20}
        className="demo-word" style={{ borderBottomColor: "var(--color-" + group + ")" }}
        onClick={() => edit([...phrase, word])}>
        {phrase.at(-1) === word && <Check className="demo-check" size={19} aria-hidden="true" />}
        {id && missing.includes(id) ? <span className="grid h-[54px] place-items-center text-xs">Sem imagem</span> : id ? <img width="54" height="54" alt="" src={getArasaacImageUrl(id)} decoding="async"
          onError={() => setMissing(current => [...current, id])} />
          : <Snowflake size={54} strokeWidth={1.6} aria-hidden="true" />}
        {word}
      </button>)}
    </div>
    <p className="demo-output" aria-live="polite" aria-atomic="true">{text || "Sua frase aparece aqui."}</p>
    <div className="flex flex-wrap gap-2">
      <button className="button-primary" type="button" disabled={!text || !supported} onClick={play}>
        {speaking ? <Square aria-hidden="true" /> : <Volume2 aria-hidden="true" />}{speaking ? "Parar" : "Ouvir exemplo"}
      </button>
      <button className="button-secondary" type="button" aria-label="Retirar última palavra" disabled={!text} onClick={() => edit(phrase.slice(0,-1))}><Undo2 aria-hidden="true" />Desfazer</button>
      <button className="button-secondary" type="button" aria-label="Limpar exemplo" disabled={!text} onClick={() => edit([])}><Trash2 aria-hidden="true" />Limpar</button>
    </div>
    <p aria-live="polite">{!supported ? "Este navegador não oferece leitura em voz alta." : error || (phrase.length >= 20 ? "Limite de 20 palavras. Desfaça ou limpe para continuar." : "")}</p>
    <Link className="inline-flex items-center min-h-11 underline text-sm" to="/creditos">Créditos dos pictogramas ARASAAC</Link>
  </section>;
}
