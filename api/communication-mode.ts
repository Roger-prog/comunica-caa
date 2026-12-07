import {
  argon2,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

class Failure extends Error {}
const required = (value?: string) => {
  if (!value?.trim()) throw new Failure("unavailable");
  return value.trim();
};
const prefix = "$argon2id$v=19$m=65536,t=3,p=1$";
function derive(message: string, nonce: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2(
      "argon2id",
      {
        message,
        nonce,
        memory: 65536,
        passes: 3,
        parallelism: 1,
        tagLength: 32,
      },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}
async function encode(password: string) {
  const salt = randomBytes(16);
  return (
    prefix +
    salt.toString("base64") +
    "$" +
    (await derive(password, salt)).toString("base64")
  );
}
async function matches(password: string, hash: string) {
  if (!hash?.startsWith(prefix)) return false;
  const [salt, key] = hash.slice(prefix.length).split("$");
  return timingSafeEqual(
    await derive(password, Buffer.from(salt, "base64")),
    Buffer.from(key, "base64"),
  );
}
async function send(
  transport: typeof fetch,
  url: string,
  headers: Record<string, string>,
  body?: object,
) {
  return transport(url, {
    method: body ? "POST" : "GET",
    headers: { ...headers, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
}

// Only setup and reset need to rule out the existing login password. Never persist
// this isolated provider session or use global sign-out on the caller's account.
async function rejectLoginPassword(
  transport: typeof fetch,
  base: string,
  apikey: string,
  email: string,
  password: string,
) {
  const result = await send(
    transport,
    base + "/auth/v1/token?grant_type=password",
    { apikey },
    { email, password },
  );
  const data = await result.json();
  if (result.ok) {
    if (data.access_token)
      await send(
        transport,
        base + "/auth/v1/logout?scope=local",
        { apikey, Authorization: "Bearer " + data.access_token },
        {},
      ).catch(() => undefined);
    throw new Failure("same");
  }
  if (result.status !== 400 || data.error_code !== "invalid_credentials")
    throw new Failure("unavailable");
}

type Input = Record<string, unknown>;
function field(input: Input, key: string, max = 128) {
  const value = input[key];
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new Failure("invalid");
  return value;
}
export async function modeAction(
  token: string,
  input: Input,
  ip: string,
  env: NodeJS.ProcessEnv,
  transport: typeof fetch = fetch,
) {
  const request = (url: string, headers: Record<string, string>, body?: object) =>
    send(transport, url, headers, body);
  const action = field(input, "action");
  const url = new URL(required(env.VITE_SUPABASE_URL));
  if (url.protocol !== "https:") throw new Failure("unavailable");
  const base = url.origin;
  const apikey = required(
    env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY,
  );
  const key = required(
    env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
  );
  const auth = await request(base + "/auth/v1/user", {
    apikey,
    Authorization: "Bearer " + token,
  });
  if (!auth.ok) throw new Failure("session");
  const user = await auth.json();
  // Decode claims only after Auth has validated this exact bearer token.
  const claims = JSON.parse(
    Buffer.from(token.split(".")[1], "base64url").toString(),
  );
  if (
    !user.id ||
    user.is_anonymous ||
    !user.email_confirmed_at ||
    !user.email ||
    claims.sub !== user.id ||
    claims.role !== "authenticated" ||
    !claims.session_id
  )
    throw new Failure("session");
  const email: string = user.email;
  const mac = (...parts: string[]) => {
    const secret = required(env.COMMUNICATION_MODE_SECRET);
    if (secret.length < 32) throw new Failure("unavailable");
    return createHmac("sha256", secret)
      .update(JSON.stringify(parts))
      .digest("hex");
  };
  async function rpc(op: string, params: Input = {}) {
    const headers: Record<string, string> = { apikey: key };
    if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
    const result = await request(base + "/rest/v1/rpc/caa_mode_service", headers, {
      u: user.id,
      s: claims.session_id,
      p: { action: op, email, ...params },
    });
    if (!result.ok) throw new Failure("unavailable");
    const data = await result.json();
    if (data.error) throw new Failure(data.error);
    return data;
  }
  const state = async (result: Promise<Input>) => {
    const { locked, configured } = await result;
    if (typeof locked !== "boolean" || typeof configured !== "boolean")
      throw new Failure("unavailable");
    return { locked, configured };
  };
  if (action === "status") return state(rpc(action));
  const origin = mac("network", ip);
  const digest = (challenge: string, code: string) =>
    mac("mode-code", user.id, email, claims.session_id, challenge, code);
  const ticket = (grant: string) =>
    mac("mode-reset", user.id, email, claims.session_id, grant);
  if (action === "send") {
    const from = required(env.COMMUNICATION_MODE_FROM);
    const apiKey = required(env.RESEND_API_KEY);
    const code = randomInt(1000000).toString().padStart(6, "0");
    const challenge = randomBytes(24).toString("hex");
    await rpc(action, { origin, challenge, digest: digest(challenge, code) });
    try {
      const mail = await request(
        "https://api.resend.com/emails",
        { Authorization: "Bearer " + apiKey },
        {
          from,
          to: [email],
          subject: "Redefinir senha do Modo Comunicação",
          text:
            "Seu código é " +
            code +
            ". Ele vale por dez minutos e só funciona no Modo Comunicação. Se você não pediu a alteração, ignore este e-mail.",
        },
      );
      if (!mail.ok || !(await mail.json()).id) throw new Failure("delivery");
    } catch {
      await rpc("cancel_send", { challenge }).catch(() => undefined);
      throw new Failure("delivery");
    }
    return {
      challenge,
      email: email[0] + "***" + email.slice(email.lastIndexOf("@")),
    };
  }
  if (action === "verify") {
    const challenge = field(input, "challenge"),
      code = field(input, "code", 6);
    if (!/^\d{6}$/.test(code)) throw new Failure("code");
    const grant = randomBytes(32).toString("hex");
    await rpc(action, {
      origin,
      challenge,
      digest: digest(challenge, code),
      grant: ticket(grant),
    });
    return { grant };
  }
  if (!["setup", "reset", "enter", "exit"].includes(action))
    throw new Failure("invalid");
  const password = field(input, "password");
  const grant = action === "reset" ? ticket(field(input, "grant")) : undefined;
  const prepared = await rpc("prepare", { origin, purpose: action, grant });
  if (action === "setup" || action === "reset") {
    if (password.length < 8 || input.confirmation !== password)
      throw new Failure("invalid");
    if (prepared.hasLogin !== false)
      await rejectLoginPassword(transport, base, apikey, email, password);
    return state(rpc(action, { hash: await encode(password), grant }));
  }
  if (!(await matches(password, prepared.hash))) throw new Failure("password");
  return state(rpc(action, { expected: prepared.hash }));
}

export async function handleCommunicationMode(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  env = process.env,
  transport: typeof fetch = fetch,
) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json");
  try {
    if (
      req.method !== "POST" ||
      req.headers["content-type"]?.split(";")[0] !== "application/json" ||
      Number(req.headers["content-length"]) > 4096
    )
      throw new Failure("invalid");
    const token = req.headers.authorization?.match(
      /^Bearer ([\w.-]{20,8192})$/,
    )?.[1];
    if (!token) throw new Failure("session");
    let input = req.body;
    if (input === undefined) {
      let raw = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        if (raw.length > 4096) throw new Failure("invalid");
      }
      input = JSON.parse(raw);
    }
    if (
      !input ||
      typeof input !== "object" ||
      JSON.stringify(input).length > 4096
    )
      throw new Failure("invalid");
    const ip = env.VERCEL
      ? String(req.headers["x-vercel-forwarded-for"] || "unknown")
          .split(",")[0]
          .trim()
      : req.socket.remoteAddress || "unknown";
    res.end(JSON.stringify(await modeAction(token, input as Input, ip, env, transport)));
  } catch (error) {
    const reason = error instanceof Failure ? error.message : "unavailable";
    res.statusCode =
      reason === "rate"
        ? 429
        : reason === "session"
          ? 401
          : reason === "unavailable"
            ? 503
            : 400;
    res.end(JSON.stringify({ error: reason }));
  }
}
export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleCommunicationMode(req, res);
}
