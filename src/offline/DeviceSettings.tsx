import { openPersonal } from "./preferences";
import { useEffect, useState } from "react";
import { rpc, snapshot, type Device } from "./devices";
import { save, seal, stored, erase } from "./vault";
import { useOnline } from "./network";
import type { PatientBoard } from "../lib/patientBoard";
export function Connectivity() {
  return useOnline() ? null : (
    <p role="status">Sem internet · A comunicação continua neste aparelho.</p>
  );
}
export function DeviceSettings({
  account,
  profile,
  token,
  board,
  reload,
}: {
  account: string;
  profile?: string;
  token: string;
  board: PatientBoard | null;
  reload: () => void;
}) {
  const [devices, list] = useState<Device[]>([]),
    [pass, set] = useState(""),
    [manual, choose] = useState(false),
    [busy, wait] = useState(false),
    [message, tell] = useState("");
  const refresh = () => rpc<Device[]>("offline_devices").then(list);
  useEffect(() => {
    void refresh().catch(() =>
      tell("Não foi possível consultar os aparelhos."),
    );
  }, [account]);
  const [conflict, ask] = useState(false);
  async function sync(resolve?: "local" | "remote") {
    wait(true);
    try {
      const box = await stored();
      if (!box) throw Error();
      const vault = await openPersonal(box, pass);
      if (vault.value.account !== account) throw Error();
      await vault.sync(account, resolve);
      ask(false);
      tell("Preferências sincronizadas.");
      reload();
    } catch (e) {
      const conflict = e instanceof Error && e.message === "conflict";
      ask(conflict);
      tell(
        conflict
          ? "Favoritos ou velocidade mudaram nos dois locais. Escolha a versão a manter."
          : "Confira o desbloqueio, a conexão e as permissões.",
      );
    } finally {
      wait(false);
      set("");
    }
  }
  async function remove(id: string) {
    await rpc("offline_revoke", { device: id });
    if ((await stored())?.id === id) await erase();
    await refresh();
  }
  async function enroll() {
    if (!profile || !board || busy) return;
    wait(true);
    tell("Preparando a cópia protegida…");
    let id = "";
    try {
      if (!navigator.serviceWorker?.controller) throw Error();
      const previous = await stored();
      if (previous && (await openPersonal(previous, pass)).value.pending) {
        tell("Sincronize as alterações locais antes de substituir a cópia.");
        return;
      }
      const data = await snapshot(account, profile, board, token);
      id = await rpc<string>("offline_enroll", { profile_id: profile });
      const box = await seal(id, data, manual ? pass : undefined);
      await save(box, previous);
      id = "";
      if (previous)
        await rpc("offline_revoke", { device: previous.id }).catch(() => {});
      await refresh();
      tell(
        "Cópia protegida salva. Teste a reabertura sem internet neste aparelho.",
      );
    } catch {
      if (id) await rpc("offline_revoke", { device: id }).catch(() => {});
      tell(
        "Não foi possível concluir. Reabra o aplicativo após a instalação, confira a conexão ou escolha uma frase local.",
      );
    } finally {
      wait(false);
      set("");
    }
  }
  return (
    <section className="surface grid gap-3 p-5">
      <h2>Comunicação sem internet</h2>
      <p>
        Em aparelho compartilhado, somente o vocabulário público fica disponível
        ao reabrir sem identificação. Em aparelho pessoal, guarde uma cópia
        protegida do perfil atual. Atualize a cópia depois de editar a prancha.
        Ela substitui a anterior neste aparelho.
      </p>
      <p>
        Imagens públicas já consultadas e vozes instaladas podem funcionar sem
        rede. O navegador pode apagar o armazenamento. A revogação depende da
        reconexão.
      </p>
      <label>
        <input
          type="checkbox"
          checked={manual}
          onChange={(e) => choose(e.target.checked)}
        />{" "}
        Usar frase local em vez do desbloqueio do aparelho
      </label>
      {manual && (
        <label>
          Frase local exclusiva (mínimo de 16 caracteres)
          <input
            type="password"
            autoComplete="new-password"
            className="input-field"
            value={pass}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      )}
      <button
        className="button-primary"
        disabled={
          busy || !profile || !board || (manual && pass.trim().length < 16)
        }
        onClick={() => void enroll()}
      >
        Autorizar como pessoal e salvar cópia
      </button>
      <button
        className="button-secondary"
        disabled={busy}
        onClick={() => void sync()}
      >
        Sincronizar favoritos e velocidade da cópia local
      </button>
      {conflict && (
        <>
          <button
            className="button-secondary"
            disabled={busy}
            onClick={() => void sync("remote")}
          >
            Manter versão da conta
          </button>
          <button
            className="button-secondary"
            disabled={busy}
            onClick={() => void sync("local")}
          >
            Manter versão local
          </button>
        </>
      )}
      <p role="status">{message}</p>
      {devices.map((d) => (
        <button
          key={d.id}
          className="button-secondary"
          onClick={() =>
            void remove(d.id)
              .then(() => tell("Acesso revogado."))
              .catch(() => tell("Não foi possível revogar."))
          }
        >
          Revogar aparelho {d.id.slice(0, 6)} ·{" "}
          {new Date(d.enrolled).toLocaleString("pt-BR")}
        </button>
      ))}
    </section>
  );
}
