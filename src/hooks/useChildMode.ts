import { useCallback, useEffect, useRef, useState } from "react";
type Action =
  "status" | "setup" | "enter" | "exit" | "send" | "verify" | "reset";
type Input = {
  action: Action;
  password?: string;
  confirmation?: string;
  grant?: string;
  challenge?: string;
  code?: string;
};
type Result = {
  configured: boolean;
  locked: boolean;
  email: string;
  challenge: string;
  grant: string;
  error?: string;
};
const errors: Record<string, string> = {
  password: "Senha incorreta.",
  same: "Escolha uma senha diferente da senha de acesso.",
  rate: "Muitas tentativas. Aguarde e tente novamente.",
  code: "Código incorreto ou expirado.",
  delivery: "Não foi possível enviar o e-mail.",
  invalid: "Confira os dados e tente novamente.",
  session: "Entre novamente para confirmar sua identidade.",
};
export function useChildMode(token?: string, enabled = false) {
  const protectedAccount = Boolean(token && enabled);
  const [validated, validate] = useState(false);
  const [status, setStatus] = useState({
    locked: protectedAccount,
    configured: true,
    checking: protectedAccount,
  });
  const [dialogMode, setDialog] = useState<"setup" | "enter" | "exit" | null>(
    null,
  );
  const [fullscreenNotice, setNotice] = useState<string | null>(null);
  const dialogOpen = useRef(false);
  useEffect(() => {
    dialogOpen.current = Boolean(dialogMode);
  }, [dialogMode]);
  const revision = useRef(0);
  const request = useCallback(
    async (input: Input) => {
      const id = ++revision.current;
      const res = await fetch("/api/communication-mode", {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(25000),
      }).catch(() => null);
      const data: Result | undefined = await res?.json().catch(() => undefined);
      if (!res?.ok || !data || data.error)
        throw Error(
          errors[data?.error ?? ""] ??
            "Não foi possível confirmar. Verifique a conexão e tente novamente.",
        );
      if (id !== revision.current) throw Error("Tente novamente.");
      if (!["verify", "send"].includes(input.action)) {
        if (
          typeof data.locked !== "boolean" ||
          typeof data.configured !== "boolean"
        )
          throw Error("Resposta inválida.");
        setStatus({
          locked: data.locked,
          configured: data.configured,
          checking: false,
        });
        validate(true);
        setNotice(null);
        if (input.action === "reset") setDialog(data.locked ? "exit" : "enter");
        if (["setup", "enter", "exit"].includes(input.action)) {
          setDialog(null);
          if (data.locked)
            void document.documentElement
              .requestFullscreen?.()
              .catch(() =>
                setNotice("A comunicação continua disponível sem tela cheia."),
              );
          else if (document.fullscreenElement)
            void document.exitFullscreen().catch(() => {});
        }
      }
      return data;
    },
    [token],
  );
  useEffect(() => {
    if (!protectedAccount) return;
    const check = () => {
      const expected = revision.current + 1;
      void request({ action: "status" }).catch(() => {
        if (expected !== revision.current) return;
        setStatus({ locked: true, configured: true, checking: false });
        validate(true);
        setNotice(
          "Não foi possível verificar a proteção. A prancha continua disponível. Reconecte para acessar os ajustes.",
        );
      });
    };
    const refresh = () => {
      if (!dialogOpen.current && document.visibilityState === "visible")
        check();
    };
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    check();
    window.addEventListener("online", check);
    return () => {
      revision.current++;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", check);
    };
  }, [protectedAccount, request]);
  return {
    isChildMode: protectedAccount && status.locked,
    checking: protectedAccount && (!validated || status.checking),
    fullscreenNotice,
    dialogMode,
    request,
    start: () => setDialog(status.configured ? "enter" : "setup"),
    requestUnlock: () => setDialog("exit"),
    cancelDialog: () => setDialog(null),
  };
}
