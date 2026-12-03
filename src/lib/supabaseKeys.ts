const publicKeyFields = ["VITE_SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_ANON_KEY"] as const;
const exposedServerKeyFields = ["VITE_SUPABASE_SECRET_KEY", "VITE_SUPABASE_SERVICE_ROLE_KEY"] as const;

export function supabaseTokenRole(token: string): unknown {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) return;
  try {
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const decoded: unknown = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")));
    if (decoded && typeof decoded === "object" && "role" in decoded) return decoded.role;
  } catch {
    return;
  }
}

export function isSupabasePublicKey(value: string) {
  return /^sb_publishable_\S+$/.test(value) || supabaseTokenRole(value) === "anon";
}

export function requirePublicSupabaseKeys(env: Record<string, string | undefined>) {
  for (const field of exposedServerKeyFields) {
    if (env[field]?.trim()) throw new Error(`${field} não pode ser usado. Configure a chave privada no servidor sem o prefixo VITE_.`);
  }
  for (const field of publicKeyFields) {
    const value = env[field]?.trim();
    if (value && !isSupabasePublicKey(value)) {
      throw new Error(`${field} deve conter uma chave pública do Supabase (publishable ou anon).`);
    }
  }
}
