import { useEffect, useId, useRef, useState } from "react";

export function LibrasPanel() {
  const [status, setStatus] = useState<"closed" | "initializing" | "loading" | "ready" | "error">("closed");
  const [attempt, setAttempt] = useState(0);
  const [translationError, setTranslationError] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const open = status !== "closed";

  useEffect(() => {
    if (status !== "initializing" && status !== "loading" && status !== "ready") return;
    if (status === "loading") frameRef.current?.scrollIntoView?.({ block: "nearest" });
    const timeout = status !== "ready" ? window.setTimeout(() => setStatus("error"), status === "loading" ? 20_000 : 120_000) : undefined;
    function receiveStatus(event: MessageEvent) {
      if (!frameRef.current || event.source !== frameRef.current?.contentWindow || event.origin !== "null") return;
      if (event.data?.type !== "comunica-vlibras") return;
      if (event.data.status === "translation-error") setTranslationError(true);
      if (event.data.status === "initializing" && status === "loading") setStatus("initializing");
      if (event.data.status === "ready" || event.data.status === "error") setStatus(event.data.status);
    }
    window.addEventListener("message", receiveStatus);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", receiveStatus);
    };
  }, [status]);

  function start() {
    setAttempt(value => value + 1);
    setTranslationError(false);
    setStatus("loading");
  }

  function close() {
    setStatus("closed");
    toggleRef.current?.focus();
  }

  return (
    <section className="my-2 w-full" aria-label="Libras">
      <button ref={toggleRef} type="button" className="button-secondary" aria-expanded={open} aria-controls={panelId}
        onClick={() => open ? close() : start()}>
        {open ? "Desativar Libras" : "Ativar Libras"}
      </button>
      <div id={panelId} hidden={!open} className="mt-2 space-y-2">
        <p className="text-sm">Ao ativar, você conecta este guia público ao serviço externo VLibras. A prancha e o histórico ficam fora do guia. Não digite dados pessoais no tradutor. Para atendimentos clínicos, conte com um intérprete profissional.</p>
        {status === "loading" && <p role="status">Carregando o intérprete de Libras…</p>}
        {status === "initializing" && <p role="status">Preparando o avatar e os controles…</p>}
        {translationError && <p role="alert">O serviço informou uma falha na tradução. Tente selecionar o texto novamente.</p>}
        {status === "ready" && <p>Selecione um trecho do guia. Se fechar o avatar ou a tradução falhar, <button type="button" className="min-h-11 underline" onClick={start}>reinicie o serviço</button>.</p>}
        {(status === "loading" || status === "initializing" || status === "ready") && (
          <iframe key={attempt} ref={frameRef} sandbox="allow-scripts" referrerPolicy="no-referrer"
            title="Intérprete VLibras" className="h-[52rem] w-full rounded-2xl border-2 lg:h-[36rem]" src="/vlibras.html" />
        )}
        {status === "error" && (
          <div role="status">
            <p>O intérprete está indisponível no momento.</p>
            <button type="button" className="button-secondary" onClick={start}>Tentar novamente</button>
          </div>
        )}
        <a className="inline-flex min-h-11 items-center underline" href="https://www.vlibras.gov.br/doc/widget/functionalities/text-translation.html"
          target="_blank" rel="noreferrer">Como traduzir textos com o VLibras</a>
      </div>
    </section>
  );
}
