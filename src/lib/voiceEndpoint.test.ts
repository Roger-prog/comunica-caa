import { afterEach, describe, expect, it, vi } from "vitest";
import { voiceResponse } from "../../api/voice";

const env = {
  VITE_SUPABASE_URL: "https://supabase.example.test",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_fixture",
  AZURE_SPEECH_KEY: "synthetic_server_value",
  AZURE_SPEECH_REGION: "brazilsouth",
};
const francisca = "online:pt-BR-FranciscaNeural";
// Each test uses its own session: the endpoint remembers verified tokens for a few minutes.
const bearer = (id: string, role = "authenticated") =>
  `Bearer mock.${Buffer.from(JSON.stringify({ role, id })).toString("base64url")}.placeholder`;
const request = (auth: string | null, body: unknown = { text: "Eu quero água", voice: francisca }) =>
  new Request("https://app.example.test/api/voice", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
    body: JSON.stringify(body),
  });
function services(id: string, user: object = {}) {
  const fetcher = vi.fn(async (url: URL | string, _init?: RequestInit) => String(url).includes("/auth/v1/user")
    ? Response.json({ id, email_confirmed_at: "2026-12-01", ...user })
    : new Response(new Uint8Array([1, 2, 3])));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

afterEach(() => vi.unstubAllGlobals());

describe("voz natural online", () => {
  it("envia à Microsoft somente o texto escapado e reutiliza a sessão verificada", async () => {
    const fetcher = services("speaker");
    const auth = bearer("speaker");
    const result = await voiceResponse(request(auth, { text: "Pão & <leite>\u0007", voice: francisca }), env);
    expect(result.status).toBe(200);
    expect(result.headers.get("content-type")).toBe("audio/mpeg");
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    const [url, init] = fetcher.mock.calls[1];
    expect(url).toBe("https://brazilsouth.tts.speech.microsoft.com/cognitiveservices/v1");
    expect(init?.body).toContain('<voice name="pt-BR-FranciscaNeural">Pão &amp; &lt;leite&gt; </voice>');
    expect(JSON.stringify(init)).not.toContain(auth);
    expect(JSON.stringify(init)).not.toContain("speaker");
    await voiceResponse(request(auth), env);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("recusa quem não tem uma conta confirmada, sem chamar o serviço de voz", async () => {
    let fetcher = services("none");
    expect((await voiceResponse(request(null), env)).status).toBe(401);
    expect((await voiceResponse(request(bearer("service", "service_role")), env)).status).toBe(401);
    expect(fetcher).not.toHaveBeenCalled();
    for (const user of [{ is_anonymous: true }, { email_confirmed_at: null }]) {
      fetcher = services("blocked", user);
      expect((await voiceResponse(request(bearer("blocked")), env)).status).toBe(401);
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });

  it("recusa entradas inválidas e responde indisponível sem configuração", async () => {
    const fetcher = services("input");
    for (const body of [{ text: "", voice: francisca }, { text: "a".repeat(401), voice: francisca }, { text: "Oi", voice: "en-US-Other" }, null])
      expect((await voiceResponse(request(bearer("input"), body), env)).status).toBe(400);
    expect((await voiceResponse(request(bearer("input")), { ...env, AZURE_SPEECH_KEY: "" })).status).toBe(503);
    expect((await voiceResponse(request(bearer("input")), { ...env, AZURE_SPEECH_REGION: "evil.example/" })).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("reaproveita o áudio do vocabulário público, mas nunca o de frases pessoais", async () => {
    const fetcher = services("cache");
    const azureCalls = () => fetcher.mock.calls.filter(([url]) => String(url).includes("microsoft")).length;
    for (let i = 0; i < 2; i++) {
      const result = await voiceResponse(request(bearer("cache"), { text: "Água", voice: francisca }), env);
      expect((await result.arrayBuffer()).byteLength).toBe(3);
    }
    expect(azureCalls()).toBe(1);
    for (let i = 0; i < 2; i++) await voiceResponse(request(bearer("cache"), { text: "Quero ver a Ana", voice: francisca }), env);
    expect(azureCalls()).toBe(3);
  });

  it("limita os pedidos por conta", async () => {
    services("busy");
    const statuses = [];
    for (let i = 0; i < 61; i++) statuses.push((await voiceResponse(request(bearer("busy")), env)).status);
    expect(statuses.slice(0, 60).every((status) => status === 200)).toBe(true);
    expect(statuses[60]).toBe(429);
  });
});
