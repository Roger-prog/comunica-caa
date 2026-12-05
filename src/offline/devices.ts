import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { validBoardPhotoBlob } from "../lib/patientBoardPhoto";

import type { PatientBoard, BoardSettings } from "../lib/patientBoard";
import type { Pictogram } from "../data/pictograms";

export type Device = { id: string; enrolled: string };
export type Snapshot = {
  account: string;
  profile: string;
  catalog: readonly Pictogram[];
  settings: BoardSettings;
  pending?: { id: string; base: Pick<BoardSettings, "favorites" | "rate"> };
};
export async function rpc<T>(name: string, args: Record<string, unknown> = {}) {
  if (!supabase) throw Error("offline");
  const { data, error } = await (supabase as SupabaseClient).rpc(name, args);
  if (error) throw error;
  return data as T;
}
async function photo(path: string, token: string) {
  const response = await fetch("/api/board-photo", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ path }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("photo");
  const blob = await response.blob();
  if (!validBoardPhotoBlob(blob)) throw Error("photo");
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
export async function snapshot(
  account: string,
  profile: string,
  board: PatientBoard,
  token: string,
): Promise<Snapshot> {
  const { applyPatientBoard } = await import("../lib/boardPresentation");
  const catalog: Pictogram[] = [];
  for (const item of applyPatientBoard(board)) {
    const { imagePath, ...rest } = item;
    catalog.push(
      imagePath ? { ...rest, imageUrl: await photo(imagePath, token) } : rest,
    );
  }
  return { account, profile, catalog, settings: board.settings };
}
