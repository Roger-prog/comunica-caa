import { supabase } from "../lib/supabase";
import {
  normalizeBoardSettings,
  type BoardSettings,
} from "../lib/patientBoardModel";
import { rpc, type Snapshot } from "./devices";
import { merge } from "./sync";
import { save, stored, unlock, type Box } from "./vault";

type Changes = Pick<BoardSettings, "favorites" | "rate">;
const pick = ({ favorites, rate }: Changes) => ({ favorites, rate });
export async function openPersonal(box: Box, password: string) {
  const vault = await unlock<Snapshot>(box, password);
  let current = box,
    value = vault.value;
  let busy = false;
  async function write(next: Snapshot) {
    const encrypted = await vault.update(next);
    await save(encrypted, current);
    current = encrypted;
    value = next;
    return value;
  }
  return {
    get value() {
      return value;
    },
    async edit(changes: Changes) {
      if (busy) throw Error("busy");
      busy = true;
      try {
        return await write({
          ...value,
          settings: { ...value.settings, ...pick(changes) },
          pending: {
            id: crypto.randomUUID(),
            base: value.pending?.base ?? pick(value.settings),
          },
        });
      } finally {
        busy = false;
      }
    },
    async sync(account: string, resolve?: "remote" | "local") {
      if (!value.pending) return value;
      if (busy || !supabase || !navigator.onLine || account !== value.account)
        throw Error("offline");
      busy = true;
      try {
        if (
          (await stored())?.revision !== current.revision ||
          !(await rpc<boolean>("offline_active", { device: current.id }))
        )
          throw Error("revoked");
        const row = await supabase
          .from("caa_board_settings")
          .select("settings,version")
          .eq("crianca_id", value.profile)
          .maybeSingle();
        if (row.error) throw row.error;
        const remote = row.data
          ? normalizeBoardSettings(row.data.settings)
          : value.pending.base;
        const changes =
          resolve === "remote"
            ? pick(remote)
            : resolve === "local"
              ? pick(value.settings)
              : merge(value.pending.base, pick(value.settings), pick(remote));
        if (!changes) throw Error("conflict");
        if (resolve !== "remote")
          await rpc("offline_apply", {
            device: current.id,
            operation: value.pending.id,
            expected: row.data?.version ?? 0,
            changes,
          });
        return await write({
          ...value,
          settings: { ...value.settings, ...changes },
          pending: undefined,
        });
      } finally {
        busy = false;
      }
    },
  };
}
