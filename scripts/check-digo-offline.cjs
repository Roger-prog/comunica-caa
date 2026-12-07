const { chromium } = require('playwright-core');
const fs = require('node:fs');
const ids = require('../src/data/bundled-pictograms.json');
const digo = require('../src/data/digo-pictograms.json');
const generated = require("../src/data/digo-generated-art.json");
const controls = ["inicio", "categorias", "essencial", "favoritos", "frases-rapidas", "teclado", "ouvir-frase"].map(name => `/pictograms/digo-controls/${name}.webp`);
const paths = [...new Set([...ids.map(id => `/pictograms/${id}.png`), ...digo.map(item => item.imageUrl), ...Object.values(generated), ...controls])];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : '/usr/bin/chromium'), headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4173') + '/login');
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('heading', { name: 'Entrar no Digo' }).waitFor();
    const failures = await page.evaluate(async paths => {
      const bad = [];
      for (const path of paths) {
        const response = await fetch(path);
        if (!response.ok || !(await response.blob()).size || !response.headers.get('content-type')?.startsWith('image/')) bad.push(path);
      }
      return bad;
    }, paths);
    if (failures.length) throw Error(`Missing offline images: ${failures}`);
    const report = { shellOffline: true, imagesOffline: paths.length, digoImagesOffline: digo.length, failures };
    fs.writeFileSync('docs/visual/offline-validation.json', JSON.stringify(report, null, 2));
    console.log(report);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
