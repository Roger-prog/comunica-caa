import { loadEnv } from "vite";
import { requireDeploymentSupabase } from "../src/lib/supabaseKeys.ts";

try {
  requireDeploymentSupabase({ ...loadEnv("production", process.cwd(), ""), ...process.env });
  console.log("Configuração de publicação validada (formato e presença das variáveis). A conexão real deve ser testada em HTTPS no ambiente de destino.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Configuração Supabase inválida.");
  process.exitCode = 1;
}
