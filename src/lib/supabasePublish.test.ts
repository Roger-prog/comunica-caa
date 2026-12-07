import { describe, it, expect } from "vitest";
import { requireDeploymentSupabase } from "./supabaseKeys";
const valid = {
  VITE_SUPABASE_URL: "https://project-example.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
  SUPABASE_SECRET_KEY: "sb_secret_fixture",
};
describe("production environment preflight", () => {
  it("accepts populated, correctly separated keys", () => expect(() => requireDeploymentSupabase(valid)).not.toThrow());
  it("accepts the legacy anon/service role keys", () => {
    const key = (role: string) => "a." + btoa(JSON.stringify({ role })).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_") + ".b";
    expect(() => requireDeploymentSupabase({ VITE_SUPABASE_URL: valid.VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY: key("anon"), SUPABASE_SERVICE_ROLE_KEY: key("service_role") })).not.toThrow();
  });
  it.each(["", "https://SEU_PROJETO.supabase.co", "http://project-example.supabase.co", "https://isolated.invalid", "https://project-example.supabase.co/auth/v1"])("rejects missing, insecure or malformed URL %s", (url) => {
    expect(() => requireDeploymentSupabase({ ...valid, VITE_SUPABASE_URL: url })).toThrow(/VITE_SUPABASE_URL/);
  });
  it("rejects missing frontend or backend credentials", () => {
    expect(() => requireDeploymentSupabase({ ...valid, VITE_SUPABASE_PUBLISHABLE_KEY: "" })).toThrow(/VITE_SUPABASE_PUBLISHABLE_KEY/);
    expect(() => requireDeploymentSupabase({ ...valid, SUPABASE_SECRET_KEY: "" })).toThrow(/configure SUPABASE_SECRET_KEY/);
    for (const key of ["fixture", "\"sb_secret_fixture\"", "sb_publishable_fixture"])
      expect(() => requireDeploymentSupabase({ ...valid, SUPABASE_SECRET_KEY: key })).toThrow(/formato inválido/);
  });
  it("rejects secret keys exposed in frontend configuration", () => {
    expect(() => requireDeploymentSupabase({ ...valid, VITE_SUPABASE_SECRET_KEY: "sb_secret_fixture" })).toThrow(/VITE_SUPABASE_SECRET_KEY/);
    expect(() => requireDeploymentSupabase({ ...valid, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_fixture" })).toThrow(/VITE_SUPABASE_PUBLISHABLE_KEY/);
  });
});
