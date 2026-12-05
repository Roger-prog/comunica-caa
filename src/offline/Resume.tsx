import { openPersonal } from "./preferences";
import { useAuth } from "../auth/AuthProvider";
import { vocabulary } from "../data/coreVocabulary";
import { useEffect, useState } from "react";
import { CommunicationBoard } from "../components/CommunicationBoard";
import { useSpeech } from "../hooks/useSpeech";
import { LOCAL_SPEECH_VOICE } from "../lib/speechEngine";
import { stored, type Box } from "./vault";
import { keyFor, forgetDevice } from "./session";
import { rpc, type Snapshot } from "./devices";
import { useOnline } from "./network";
export default function Resume({
  initial,
  revoked,
  back,
}: {
  initial?: Partial<Snapshot>;
  revoked: boolean;
  back: () => Promise<void>;
}) {
  const [board, set] = useState(initial),
    [box, keep] = useState<Box>(),
    [pass, pw] = useState(""),
    [notice, tell] = useState("");
  const { user } = useAuth();
  const [vault, hold] = useState<Awaited<ReturnType<typeof openPersonal>>>();
  const [conflict, ask] = useState(false);
  const online = useOnline(),
    speech = useSpeech(undefined, keyFor(board?.account, board?.profile));
  useEffect(() => {
    if (revoked) {
      set(undefined);
      keep(undefined);
      return;
    }
    void stored()
      .then(keep)
      .catch(() => {});
  }, [revoked]);
  async function sync(resolve?: "local" | "remote") {
    if (!user || !vault) return;
    try {
      set(await vault.sync(user.id, resolve));
      ask(false);
      tell("Preferências sincronizadas.");
    } catch (e) {
      const conflict = e instanceof Error && e.message === "conflict";
      ask(conflict);
      tell(
        conflict
          ? "As preferências também mudaram em outro aparelho. Escolha a versão para favoritos e velocidade."
          : "Alterações protegidas neste aparelho. Entre na conta e sincronize nos ajustes.",
      );
    }
  }
  useEffect(() => {
    if (online && user && vault?.value.pending) void sync();
  }, [online, user?.id, vault]);
  async function resume() {
    if (!box) return;
    try {
      if (
        online &&
        !(await rpc<boolean>("offline_active", { device: box.id }))
      ) {
        forgetDevice("revoke");
        return;
      }
      const unlocked = await openPersonal(box, pass);
      const value = unlocked.value;
      if ((await stored())?.revision !== box.revision) throw Error();
      hold(unlocked);
      set(value);
      tell("");
    } catch {
      tell(
        "Não foi possível abrir a cópia protegida. Confira o desbloqueio ou use a prancha pública.",
      );
    } finally {
      pw("");
    }
  }
  return (
    <main className="mx-auto max-w-screen-2xl p-3">
      <div className="flex flex-wrap items-center gap-3">
        <strong>
          {revoked
            ? "Acesso revogado"
            : board
              ? "Comunicação neste aparelho"
              : "Vocabulário público"}
        </strong>
        {!board && box && (
          <>
            {!box.credential && (
              <label>
                Frase local
                <input
                  type="password"
                  className="input-field"
                  value={pass}
                  onChange={(e) => pw(e.target.value)}
                />
              </label>
            )}
            <button className="button-primary" onClick={() => void resume()}>
              Desbloquear prancha pessoal
            </button>
          </>
        )}
        {online && (
          <button
            className="button-secondary"
            onClick={() => void back().catch(() => tell("Confira a conexão."))}
          >
            Voltar ao acesso da conta
          </button>
        )}
        <p role="status">{notice}</p>
      </div>
      {vault && board?.settings && board.catalog && (
        <details className="my-2">
          <summary className="min-h-12 cursor-pointer">
            Favoritos e velocidade neste aparelho
          </summary>
          <label>
            Velocidade
            <select
              className="input-field"
              value={board.settings.rate}
              onChange={(e) =>
                void vault
                  .edit({
                    ...vault.value.settings,
                    rate: Number(e.target.value),
                  })
                  .then(set)
                  .catch(() => tell("Não foi possível salvar."))
              }
            >
              {[0.5, 0.7, 0.85, 1, 1.15, 1.3, 1.5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Adicionar ou retirar favorito
            <select
              className="input-field"
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (!id) return;
                const d = vault.value.settings;
                void vault
                  .edit({
                    ...d,
                    favorites: d.favorites.includes(id)
                      ? d.favorites.filter((x) => x !== id)
                      : [...d.favorites, id],
                  })
                  .then(set)
                  .catch(() => tell("Não foi possível salvar."));
              }}
            >
              <option value="">Escolha uma palavra</option>
              {vocabulary(board.catalog, board.settings).map((i) => (
                <option key={i.id} value={i.id}>
                  {board.settings!.favorites.includes(i.id) ? "★ " : ""}
                  {i.label}
                </option>
              ))}
            </select>
          </label>
          {vault.value.pending && (
            <p>Há alterações locais para sincronizar após entrar na conta.</p>
          )}
          {online && user && (
            <button className="button-secondary" onClick={() => void sync()}>
              Sincronizar
            </button>
          )}
          {conflict && (
            <>
              <button
                className="button-secondary"
                onClick={() => void sync("remote")}
              >
                Usar versão da conta
              </button>
              <button
                className="button-secondary"
                onClick={() => void sync("local")}
              >
                Usar versão local
              </button>
            </>
          )}
        </details>
      )}
      <CommunicationBoard
        continuityKey={keyFor(board?.account, board?.profile)}
        catalog={board?.catalog}
        settings={board?.settings}
        speech={speech}
        voiceURI={
          speech.voices.some((v) => v.voiceURI === LOCAL_SPEECH_VOICE)
            ? LOCAL_SPEECH_VOICE
            : (board?.settings?.voiceURI ?? "")
        }
        rate={board?.settings?.rate ?? 1}
        largeCards={false}
        onSelect={() => {}}
        onPlayback={() => {}}
      />
    </main>
  );
}
