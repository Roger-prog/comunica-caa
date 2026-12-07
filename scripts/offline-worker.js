// FILES, PICTURES and VERSION are injected from the final production bundle.
const prefix = "comunica-shell-";
const shell = prefix + VERSION;
const pictures = new Set(PICTURES.map(id => "/api/arasaac-image?id=" + id));
const images = "comunica-public-pictures-v1";

self.addEventListener("install", event => {
  event.waitUntil(caches.open(shell).then(cache => cache.addAll(
    FILES.map(path => new Request(path, {cache:"reload",credentials:"same-origin"}))
  )));
});
// Wait for existing tabs to close. Never reload an active conversation.
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys())
      if (key.startsWith(prefix) && key !== shell) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener("message", event => {
  if (event.data !== "ready") return;
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    const keys = new Set((await cache.keys()).map(req => new URL(req.url).pathname));
    event.ports[0]?.postMessage(FILES.every(path => keys.has(path)));
  })());
});
self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || req.headers.has("authorization")) return;
  const path = url.pathname + url.search;
  if (pictures.has(path)) {
    event.respondWith((async () => {
      const cached = await caches.match(path,{cacheName:images});
      if (cached) return cached;
      const res = await fetch(path,{credentials:"same-origin",referrerPolicy:"no-referrer"});
      if (res.ok && !res.redirected && /^image\/(png|webp|jpeg)/.test(res.headers.get("content-type") || "")) {
        const copy = res.clone();
        await caches.open(images).then(cache => cache.put(path,copy)).catch(()=>{});
      }
      return res;
    })());
  } else if (req.mode === "navigate" && !url.pathname.startsWith("/api/") && url.pathname !== "/vlibras.html") {
    event.respondWith(fetch(req).catch(async () => (await caches.match("/index.html",{cacheName:shell})) || Response.error()));
  } else if (FILES.includes(path)) {
    event.respondWith(caches.match(path,{cacheName:shell}).then(hit => hit || fetch(req)));
  }
});
