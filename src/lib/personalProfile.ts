import { supabase } from "./supabase";
import { verifiedAccount } from "./accountSecurity";
export type PersonalDetails = { full_name: string; photo_data: string | null };
export async function loadPersonalDetails(id: string): Promise<PersonalDetails> {
  if (!supabase) throw new Error("unavailable");
  const { data, error } = await supabase.from("caa_personal_profiles").select("full_name,photo_data").eq("user_id", id).maybeSingle();
  if (error) throw error;
  return data ?? { full_name: "", photo_data: null };
}
export async function saveDisplayName(id: string, name: string) {
  if (!name.trim() || name.trim().length > 80) throw new Error("invalid_name");
  const { client } = await verifiedAccount(id);
  const { error } = await client.from("caa_profiles").update({ nome: name.trim() }).eq("id", id).select("id").single();
  if (error) throw error;
}
export async function savePersonalDetails(id: string, details: PersonalDetails) {
  const { client } = await verifiedAccount(id);
  const { error } = await client.from("caa_personal_profiles").upsert({ user_id: id, ...details });
  if (error) throw error;
}
export function profilePhotoData(photo: Blob): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(photo.type) || photo.size > 1048576) return Promise.reject(new Error("Escolha uma foto de até 1 MB em JPEG, PNG ou WebP."));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Foto inválida."));
    reader.onerror = () => reject(new Error("Não foi possível preparar a foto."));
    reader.readAsDataURL(photo);
  });
}
