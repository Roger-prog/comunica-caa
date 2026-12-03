import { afterEach, describe, expect, it, vi } from "vitest";
import { boardPhotoResponse } from "../../api/board-photo";
import { requirePublicSupabaseKeys } from "./supabaseKeys";

const patientId = "00000000-0000-4000-8000-000000000101";
const path = patientId + "/00000000-0000-4000-8000-000000000102";
const token = (role: string) => `mock.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.placeholder`;
const authorization = `Bearer ${token("authenticated")}`;
const env = {
  VITE_SUPABASE_URL: "https://supabase.example.test",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_fixture",
  SUPABASE_SERVICE_ROLE_KEY: "synthetic_server_value",
};
function request(photoPath = path, auth: string | null = authorization) {
  return new Request("https://app.example.test/api/board-photo", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
    body: JSON.stringify({ path: photoPath }),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("entrega de fotos privadas da prancha", () => {
  it("blocks a request after the membership is revoked without reaching Storage", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json([{ image_path: path }]))
      .mockResolvedValueOnce(new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9])))
      .mockResolvedValueOnce(Response.json([{ image_path: path }]))
      .mockResolvedValueOnce(Response.json([]));
    vi.stubGlobal("fetch", fetcher);

    const firstResponse = await boardPhotoResponse(request(), env);
    expect(firstResponse.status).toBe(200);
    expect(firstResponse.headers.get("cache-control")).toBe("private, no-store");
    expect(firstResponse.headers.get("content-type")).toBe("image/jpeg");
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe(authorization);
    expect(fetcher.mock.calls[0][0].searchParams.get("crianca_id")).toBe("eq." + patientId);
    expect(fetcher.mock.calls[1][1].headers.Authorization).toBe("Bearer synthetic_server_value");
    expect(fetcher.mock.calls[2][1].headers.Authorization).toBe(authorization);
    expect((await boardPhotoResponse(request(), env)).status).toBe(404);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("withholds the image if the relationship changes during a Storage read", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json([{ image_path: path }]))
      .mockResolvedValueOnce(new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9])))
      .mockResolvedValueOnce(Response.json([]));
    vi.stubGlobal("fetch", fetcher);
    const response = await boardPhotoResponse(request(), env);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ status: "unavailable" });
  });

  it("requires an end-user session and a public key for the permission check", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect((await boardPhotoResponse(request(path, `Bearer ${token("service_role")}`), env)).status).toBe(401);
    expect((await boardPhotoResponse(request(), { ...env, VITE_SUPABASE_PUBLISHABLE_KEY: token("service_role") })).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects missing sessions, invalid paths and another patient's image", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json([{ image_path: "other" }]));
    vi.stubGlobal("fetch", fetcher);
    expect((await boardPhotoResponse(request(path, null), env)).status).toBe(401);
    expect((await boardPhotoResponse(request("../profile.png"), env)).status).toBe(400);
    expect((await boardPhotoResponse(request(), env)).status).toBe(404);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("never returns an active document as an image and fails closed on connectivity errors", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json([{ image_path: path }]))
      .mockResolvedValueOnce(new Response("<svg xmlns='http://www.w3.org/2000/svg'/>"))
      .mockRejectedValueOnce(new TypeError("offline"));
    vi.stubGlobal("fetch", fetcher);
    expect((await boardPhotoResponse(request(), env)).status).toBe(502);
    expect((await boardPhotoResponse(request(), env)).status).toBe(502);
  });
});

describe("credenciais públicas no build", () => {
  it("permite inicializar a demo e configurar chaves públicas", () => {
    expect(() => requirePublicSupabaseKeys({})).not.toThrow();
    expect(() => requirePublicSupabaseKeys({
      VITE_SUPABASE_PUBLISHABLE_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY,
      VITE_SUPABASE_ANON_KEY: token("anon"),
      SUPABASE_SECRET_KEY: "sb_secret_test_fixture",
    })).not.toThrow();
  });

  it("rejeita uma credencial privilegiada mesmo em variável secundária", () => {
    expect(() => requirePublicSupabaseKeys({
      VITE_SUPABASE_PUBLISHABLE_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY,
      VITE_SUPABASE_ANON_KEY: token("service_role"),
    })).toThrow(/VITE_SUPABASE_ANON_KEY/);
    expect(() => requirePublicSupabaseKeys({ VITE_SUPABASE_SECRET_KEY: "sb_secret_test_fixture" }))
      .toThrow(/VITE_SUPABASE_SECRET_KEY/);
  });
});
