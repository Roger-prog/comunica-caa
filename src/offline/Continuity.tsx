import { supabase } from "../lib/supabase";
import {
  lazy,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import {
  activeBoard,
  detachBoard,
  clearMemory,
  eligible,
  forgetDevice,
  recognize,
  signal,
} from "./session";
import { stored } from "./vault";
import { rpc } from "./devices";
import { useOnline, useNetworkChecked } from "./network";

const Resume = lazy(() => import("./Resume"));
export function Continuity({ children }: { children: ReactNode }) {
  const { user, session, isMock, isRecovery, signOut, retrySession } =
    useAuth();
  const account =
    !isMock && !isRecovery && user?.emailConfirmed ? user.id : undefined;
  const online = useOnline(),
    checked = useNetworkChecked();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"normal" | "resume" | "revoked" | "logout">(
    "normal",
  );
  const [generation, setGeneration] = useState(0);
  const [expired, setExpired] = useState(false);
  const expiry = session?.expires_at;
  useEffect(() => {
    setExpired(false);
    if (!expiry) return;
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, expiry * 1000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expiry]);
  useLayoutEffect(() => {
    if (account) void recognize(account).catch(() => {});
  }, [account]);
  useEffect(() => {
    function forget() {
      setGeneration((n) => n + 1);
      setMode("normal");
    }
    function receive(e: StorageEvent) {
      if (e.key !== signal || !e.newValue) return;
      clearMemory();
      if (e.newValue.includes('"revoke"')) setMode("revoked");
      else if (session) {
        setMode("logout");
        // A peer already removed the installation. Do not echo its logout.
        void (async () => {
          const result = await supabase?.auth.signOut({ scope: "local" });
          if (!result?.error) {
            navigate("/login", { replace: true });
            setMode("normal");
          }
        })().catch(() => {});
      }
    }
    window.addEventListener("comunica:forget", forget);
    window.addEventListener("storage", receive);
    return () => {
      window.removeEventListener("comunica:forget", forget);
      window.removeEventListener("storage", receive);
    };
  }, [session, navigate]);
  useEffect(() => {
    if (!online || isMock) return;
    let disposed = false;
    async function check() {
      const box = await stored();
      if (
        box &&
        !(await rpc<boolean>("offline_active", { device: box.id })) &&
        !disposed &&
        (await stored())?.id === box.id
      ) {
        forgetDevice("revoke");
        setMode("revoked");
      }
    }
    const run = () => {
      void check().catch(() => {});
    };
    run();
    const timer = setInterval(run, 60000);
    window.addEventListener("focus", run);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("focus", run);
    };
  }, [online, isMock, account]);
  const live = activeBoard();
  const same = live && (!session || session.user.id === live.account);
  const lost =
    same &&
    (!session || expired || (!online && !account)) &&
    pathname === "/prancha";
  const offline =
    !online && eligible() && !(same && account && pathname === "/prancha");
  const show =
    !isMock &&
    !isRecovery &&
    (!session || !live || same) &&
    (mode === "resume" || mode === "revoked" || lost || offline);
  useEffect(() => {
    if (show && mode === "normal") setMode("resume");
  }, [show, mode]);
  if (!checked) return <p role="status">Abrindo a prancha…</p>;
  if (mode === "logout")
    return (
      <button
        className="button-primary"
        onClick={() => void signOut().then(() => setMode("normal"))}
      >
        Concluir saída da conta
      </button>
    );
  if (!show) return <>{children}</>;
  return (
    <Resume
      key={generation}
      initial={same ? live : undefined}
      revoked={mode === "revoked"}
      back={async () => {
        await retrySession();
        detachBoard();
        setMode("normal");
        navigate("/login", { replace: true });
      }}
    />
  );
}
