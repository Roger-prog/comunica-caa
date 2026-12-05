const fs = require("fs"),
  http = require("http"),
  path = require("path"),
  { execFile } = require("child_process");
const { chromium } = require("playwright-core");
const v = "app",
  root = path.resolve("dist"),
  out = path.resolve("node_modules/.cache/board-check");
fs.mkdirSync(out, { recursive: true });
if (
  !fs
    .readdirSync(path.join(root, "assets"))
    .some(
      (f) =>
        f.endsWith(".js") &&
        fs
          .readFileSync(path.join(root, "assets", f), "utf8")
          .includes("https://isolated.invalid"),
    )
)
  throw Error("Gere primeiro o build isolado de homologação");
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost"),
    id = u.searchParams.get("id");
  if (u.pathname === "/api/arasaac-image" && /^\d+$/.test(id)) {
    const file = out + "/" + id + ".png",
      finish = () => {
        if (!fs.existsSync(file)) {
          res.writeHead(404);
          return res.end();
        }
        res.setHeader("content-type", "image/png");
        res.end(fs.readFileSync(file));
      };
    if (fs.existsSync(file)) return finish();
    return execFile(
      "curl",
      [
        "-fsS",
        "--max-time",
        "10",
        "-o",
        file,
        "https://static.arasaac.org/pictograms/" + id + "/" + id + "_500.png",
      ],
      finish,
    );
  }
  if (u.pathname === "/api/communication-mode") {
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ configured: false, locked: false }));
  }
  const f = path.join(
    root,
    path.extname(u.pathname) ? u.pathname : "index.html",
  );
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader(
    "Content-Type",
    {
      ".html": "text/html",
      ".js": "text/javascript",
      ".css": "text/css",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".woff2": "font/woff2",
      ".webmanifest": "application/manifest+json",
      ".mp3": "audio/mpeg",
    }[path.extname(f)] || "application/octet-stream",
  );
  res.end(fs.readFileSync(f));
});
const id = "11111111-1111-4111-8111-111111111111",
  pid = "33333333-3333-4333-8333-333333333333",
  now = new Date().toISOString(),
  user = {
    id,
    email: "ensaio@example.test",
    aud: "authenticated",
    role: "authenticated",
    created_at: now,
    email_confirmed_at: now,
    app_metadata: {},
    user_metadata: {},
  },
  enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"),
  session = {
    user,
    access_token:
      enc({ alg: "HS256" }) +
      "." +
      enc({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 }) +
      ".test",
    refresh_token: "test",
    expires_in: 3600,
    token_type: "bearer",
  };
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({
    channel: process.env.BROWSER || "chrome",
    headless: !process.argv.includes("--inspect-board"),
  });
  try {
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      [390, 844],
    ]) {
      const c = await browser.newContext({
        viewport: { width, height },
        locale: "pt-BR",
        serviceWorkers: "block",
      });
      await c.route("**/*", (route) => {
        const req = route.request(),
          u = new URL(req.url());
        if (u.origin === base) return route.continue();
        if (u.host !== "isolated.invalid") return route.abort();
        const name = u.pathname.split("/").pop(),
          profile = { id, nome: "Marina", role: "responsavel" };
        const data =
          {
            token: session,
            user,
            caa_profiles: req.headers().accept?.includes("vnd.pgrst.object")
              ? profile
              : [profile],
            criancas: [
              {
                id: pid,
                usuario_id: id,
                nome: "Alex",
                created_at: now,
                updated_at: now,
              },
            ],
            has_caa_board_access: true,
            summarize_caa_activity: { days: [] },
          }[name] ?? [];
        return route.fulfill({
          json: data,
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
          },
        });
      });
      const p = await c.newPage();
      p.setDefaultTimeout(7000);
      p.on("pageerror", (e) => console.log("error", e.message));
      await p.addInitScript(() => {
        window.metrics = { cls: 0, lcp: 0 };
        new PerformanceObserver((l) => {
          for (const e of l.getEntries())
            if (!e.hadRecentInput) metrics.cls += e.value;
        }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) metrics.lcp = e.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
      });
      async function shot(name) {
        await p.evaluate(() => document.fonts.ready);
        await p.waitForTimeout(550);
        await p.screenshot({
          path: out + "/" + v + name + width + ".png",
          fullPage: true,
        });
        await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
        console.log(
          JSON.stringify({
            v,
            width,
            name,
            ...(await p.evaluate(async () => ({
              ...metrics,
              overflow: document.documentElement.scrollWidth - innerWidth,
              axe: (
                await axe.run({
                  runOnly: {
                    type: "tag",
                    values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
                  },
                })
              ).violations.map((x) => [x.id, x.nodes[0].target]),
            }))),
          }),
        );
      }
      await p.goto(base + "/login");
      await p.waitForSelector("#auth-email");
      await shot("login");
      await p.fill("#auth-email", user.email);
      await p.fill("#auth-password", "senha-ficticia");
      await p.getByRole("button", { name: "Entrar na minha conta" }).click();
      try {
        await p
          .getByRole("button", { name: "Falar Água", exact: true })
          .waitFor();
      } catch (e) {
        console.log((await p.locator("body").innerText()).slice(0, 900));
        throw e;
      }
      await p.evaluate(() =>
        Promise.all(
          [...document.images].map((i) => {
            i.loading = "eager";
            return i.decode().catch(() => {});
          }),
        ),
      );
      await shot("board");
      if (process.argv.includes("--inspect-board")) {
        console.log("Dados fictícios. Feche a aba para terminar.");
        await p.waitForEvent("close", { timeout: 0 });
        break;
      }
      if (v === "app") {
        for (const name of ["Falar Eu", "Falar Quero", "Bebidas", "Falar Água"])
          await p.getByRole("button", { name, exact: true }).click();
        require("node:assert/strict").equal(
          (await p.locator(".aac-message").textContent()).trim(),
          "Eu quero água",
        );
        await shot("phrase");
      }
      await c.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
  server.close();
});
