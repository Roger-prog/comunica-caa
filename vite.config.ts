import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { handleCommunicationMode } from "./api/communication-mode.ts";
import mappings from "./src/data/arasaac-mappings.json" with { type: "json" };
import bundledPictograms from "./src/data/bundled-pictograms.json" with { type: "json" };
import digoPictograms from "./src/data/digo-pictograms.json" with { type: "json" };
import generatedDigoArt from "./src/data/digo-generated-art.json" with { type: "json" };
const digoControls = ["inicio", "categorias", "essencial", "favoritos", "frases-rapidas", "teclado", "ouvir-frase"].map(name => `/pictograms/digo-controls/${name}.webp`);

function offlineShell(): Plugin {
  return {
    name: "comunica-offline",
    enforce: "post",
    apply: "build",
    generateBundle(_, bundle) {
      const files = ["/conversa.svg", "/index.html", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png", "/icon-512.png",
        ...bundledPictograms.map(id => `/pictograms/${id}.png`),
        ...new Set([...digoPictograms.map(item => item.imageUrl), ...Object.values(generatedDigoArt), ...digoControls]),
        "/pictograms/CREDITS.txt",
        ...Object.keys(bundle).filter(name => /\.(js|css|woff2?|mp3|svg|png)$/.test(name)).map(name => "/" + name)];
      const worker = readFileSync("scripts/offline-worker.js", "utf8");
      const config = "const FILES=" + JSON.stringify(files) + ",PICTURES=" + JSON.stringify(Object.values(mappings)) + ";";
      const html = bundle["index.html"];
      const hash = createHash("sha256").update(config + worker + (html?.type === "asset" ? html.source : ""));
      for (const url of new Set([...digoPictograms.map(item => item.imageUrl), ...Object.values(generatedDigoArt), ...digoControls])) hash.update(readFileSync("public" + url));
      const version = hash.digest("hex");
      this.emitFile({type:"asset", fileName:"sw.js", source:config + "const VERSION=" + JSON.stringify(version) + ";\n" + worker});
    },
  };
}
import { defineConfig, loadEnv, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { handleBoardPhoto } from "./api/board-photo.ts";
import { handleVoice } from "./api/voice.ts";
import { handleArasaacImage, handleArasaacSearch } from "./src/lib/arasaacProxy.ts";
import { requireDeploymentSupabase, requirePublicSupabaseKeys } from "./src/lib/supabaseKeys.ts";

function localBoardApi(mode: string): Plugin {
  function configure(server: { middlewares: Connect.Server }) {
    const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
    server.middlewares.use((request, response, next) => {
      const url = new URL(request.url ?? "/", "http://localhost");
      if (url.pathname === "/api/communication-mode") { void handleCommunicationMode(request,response,env); return; }
      if (url.pathname === "/api/board-photo" || url.pathname === "/api/voice") {
        const handle = url.pathname === "/api/voice" ? handleVoice : handleBoardPhoto;
        void handle(request, response, env).catch(() => {
          if (response.headersSent) return response.end();
          response.writeHead(502, { "Cache-Control": "private, no-store" });
          return response.end();
        });
        return;
      }

      const handler = url.pathname === "/api/arasaac-search" ? handleArasaacSearch
        : url.pathname === "/api/arasaac-image" ? handleArasaacImage : null;
      if (!handler) return next();

      void (async () => {
        try {
          const result = await handler(new Request(url, { method: request.method }));
          const body = Buffer.from(await result.arrayBuffer());
          response.writeHead(result.status, Object.fromEntries(result.headers));
          response.end(body);
        } catch {
          response.writeHead(502, { "Cache-Control": "no-store" });
          response.end();
        }
      })();
    });
  }

  return {
    name: "comunica-local-board-api",
    configureServer: configure,
    configurePreviewServer: configure,
  };
}

export default defineConfig(({ mode, command }) => {
  if (mode === "isolated-lab" && (process.env.VERCEL || process.env.NETLIFY)) {
    throw Error("O laboratório só pode ser gerado no computador local.");
  }
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  if (command === "build" && (process.env.VERCEL || process.env.VERCEL_ENV || process.env.NETLIFY)) {
    requireDeploymentSupabase(env);
  }
  if(process.env.VERCEL_ENV==="preview"){
    const origin=new URL(env.VITE_SUPABASE_URL||"https://missing.invalid").origin;
    const digest=createHash("sha256").update(origin).digest("hex");
    if(origin.endsWith(".invalid")){
      throw Error("Configure um Supabase de homologação isolado no ambiente Preview. VITE_SUPABASE_URL está ausente ou inválida.");
    }
    if(digest==="28cb0840f183d0318313501a1177669f1aba19d7e6513dc6597a30cd3b24d4e4"){
      throw Error("Configure um Supabase de homologação isolado no ambiente Preview. VITE_SUPABASE_URL aponta para o projeto de produção.");
    }
  }
  requirePublicSupabaseKeys(env);
  return {
    plugins: [react(), tailwindcss(), localBoardApi(mode), offlineShell()],
    // Prebundle lazy voice dependencies before the first phrase: otherwise Vite
    // can reload the page at the first pictogram selection in a new installation.
    optimizeDeps: { include: ["@diffusionstudio/piper-wasm/build/piper_phonemize.js", "onnxruntime-web/wasm"] },
    server: {
      port: 5173,
      strictPort: false,
      proxy: {
        "/api/tts": { target: "http://127.0.0.1:8000", changeOrigin: true },
      },
    },
    preview: { port: 4173, strictPort: true },
  };
});
