import { useEffect, useId, useRef, useState } from "react";
import { Languages, Minimize2, X, Hand } from "lucide-react";

export interface LibrasTextActions {
  selectedText?: string;
  sentenceText?: string;
}

// Text props remain compatible with the board; private content never enters the guide.
export function LibrasPanel({ integrated = false }: LibrasTextActions & { integrated?: boolean }) {
  const [status, setStatus] = useState<"closed" | "loading" | "initializing" | "ready" | "error">("closed");
  const [minimized, setMinimized] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [translationError, setTranslationError] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const panelId = useId();
  const open = status !== "closed";

  useEffect(() => {
    if (status === "closed" && restoreFocus.current) {
      toggleRef.current?.focus();
      restoreFocus.current = false;
    }
    if (status === "closed" || status === "error") return;
    const timeout = status === "ready" ? undefined : window.setTimeout(
      () => setStatus("error"), status === "initializing" ? 120_000 : 20_000,
    );
    const receive = (event: MessageEvent) => {
      if (!frameRef.current || event.source !== frameRef.current.contentWindow || event.origin !== "null") return;
      if (event.data?.type !== "comunica-vlibras") return;
      if (event.data.status === "initializing" && status === "loading") setStatus("initializing");
      if (event.data.status === "translation-error") setTranslationError(true);
      if (event.data.status === "ready") setStatus("ready");
      if (event.data.status === "error") setStatus("error");
    };
    window.addEventListener("message", receive);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", receive);
    };
  }, [status, attempt]);

  function close() {
    restoreFocus.current = true;
    setStatus("closed");
    setMinimized(false);
  }

  function start() {
    setTranslationError(false);
    setMinimized(false);
    setStatus("loading");
    setAttempt((value) => value + 1);
  }

  return (
    <section className={integrated ? "libras-integrated" : "libras-panel"} aria-label="Libras">
      {!open ? (
        <button ref={toggleRef} type="button" className="libras-toggle" aria-expanded="false" aria-controls={panelId} onClick={start}>
          <Languages size={20} aria-hidden="true" />
          <span>Ativar Libras</span>
        </button>
      ) : (
        <div id={panelId} className={minimized ? "libras-widget libras-widget-minimized" : "libras-widget"}>
          <header className="libras-widget-header">
            <span><Hand size={18} aria-hidden="true" /> Libras</span>
            <div>
              <button type="button" aria-label={minimized ? "Reabrir Libras" : "Minimizar Libras"} aria-expanded={!minimized} onClick={() => setMinimized((value) => !value)}>
                <Minimize2 size={17} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Desativar Libras" onClick={close}><X size={18} aria-hidden="true" /></button>
            </div>
          </header>
          <div className="libras-widget-body" hidden={minimized} style={minimized ? { display: "none" } : undefined}>
            <p className="libras-privacy">Ao ativar, você conecta este guia público ao serviço externo VLibras. A prancha e o histórico ficam fora do guia.</p>
            <p>Este guia não traduz automaticamente os pictogramas ou a frase composta. Selecione um texto público dentro do guia para traduzi-lo.</p>
            {status === "loading" && <p role="status">Conectando ao VLibras…</p>}
            {status === "initializing" && <p role="status">Preparando o avatar e os controles…</p>}
            {translationError && <p role="alert">O serviço informou uma falha na tradução. Tente selecionar o texto novamente.</p>}
            {status === "ready" && <p>Se fechar o avatar ou a tradução falhar, <button type="button" onClick={start}>Reiniciar serviço</button>.</p>}
            {status === "error" && (
              <div role="status">
                <p>VLibras indisponível no momento. Continue usando a prancha offline.</p>
                <button type="button" onClick={start}>Tentar novamente</button>
              </div>
            )}
            {(status === "loading" || status === "initializing" || status === "ready") && (
              <iframe key={attempt} ref={frameRef} sandbox="allow-scripts" referrerPolicy="no-referrer"
                title="Guia público em Libras" src="/vlibras.html" />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
