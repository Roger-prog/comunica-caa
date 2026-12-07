// Downloads only IDs already reviewed in the repository; retains ARASAAC attribution.
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);
const catalog = require('../src/data/board-catalog.generated.json');
const ids = [...new Set(catalog.flatMap(item => item.arasaacId ? [item.arasaacId] : []))];
fs.mkdirSync('public/pictograms', { recursive: true });
(async () => {
  let cursor = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (cursor < ids.length) {
      const id = ids[cursor++], path = `public/pictograms/${id}.png`;
      if (!fs.existsSync(path)) await run('curl.exe', ['-fSs', '--retry', '2', '--max-time', '25', '-o', path, `https://static.arasaac.org/pictograms/${id}/${id}_500.png`]);
      const bytes = fs.readFileSync(path);
      if (!bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw Error(`Invalid PNG: ${id}`);
    }
  }));
  fs.writeFileSync('src/data/bundled-pictograms.json', JSON.stringify(ids));
  fs.writeFileSync('public/pictograms/CREDITS.txt', 'Pictogramas ARASAAC por Sergio Palao. Propriedade do Governo de Aragão. Licença CC BY-NC-SA 4.0.\nhttps://arasaac.org/terms-of-use\nhttps://creativecommons.org/licenses/by-nc-sa/4.0/\nImagens originais, sem modificações.\n');
  console.log(`${ids.length} PNGs validated and bundled.`);
})().catch(error => { console.error(error.message); process.exit(1); });
