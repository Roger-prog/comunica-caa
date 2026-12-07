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

/** Refuse publishing an app whose authentication cannot start. Never log key values. */
export function requireDeploymentSupabase(env: Record<string, string | undefined>) {
  requirePublicSupabaseKeys(env);
  const url = env.VITE_SUPABASE_URL?.trim();
  let project: URL;
  try {
    project = new URL(url || "");
    if (project.protocol !== "https:" || project.username || project.password ||
      project.pathname !== "/" || project.search || project.hash ||
      project.hostname.includes("seu_projeto") || project.hostname.endsWith(".invalid") ||
      !project.hostname.endsWith(".supabase.co")) throw new Error("invalid URL");
  } catch {
    throw new Error("Publicação cancelada: configure VITE_SUPABASE_URL com a Project URL HTTPS do seu projeto Supabase.");
  }
  if (!(env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim())) {
    throw new Error("Publicação cancelada: configure VITE_SUPABASE_PUBLISHABLE_KEY ou VITE_SUPABASE_ANON_KEY na plataforma.");
  }
  // The key below is intentionally server-only; the frontend must not receive it.
  const serverKey = env.SUPABASE_SECRET_KEY?.trim() || env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serverKey && !/^sb_secret_\S+$/.test(serverKey) && supabaseTokenRole(serverKey) !== "service_role")
    throw new Error("Publicação cancelada: SUPABASE_SECRET_KEY ou SUPABASE_SERVICE_ROLE_KEY foi recebida com formato inválido. Use a chave completa que começa com sb_secret_ (ou a service_role legada), sem aspas nem o nome da variável.");
  if (!serverKey)
    throw new Error("Publicação cancelada: configure SUPABASE_SECRET_KEY ou SUPABASE_SERVICE_ROLE_KEY no servidor (necessária para fotos privadas e modo comunicação). Nunca use prefixo VITE_.");
}
