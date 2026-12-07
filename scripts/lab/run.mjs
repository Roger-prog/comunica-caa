// An explicit local command; never loaded by Vite or by the deployed API.
import {build} from 'vite';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {start} from './server.mjs';

if (process.env.VERCEL || process.env.NETLIFY) {
  throw Error('O laboratório só pode ser iniciado no computador local.');
}
const project = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(project);
// Override public configuration without reading or altering the real .env file.
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:4186';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_lab';
process.env.VITE_SUPABASE_ANON_KEY = '';
const cache = path.join(project, 'node_modules/.cache/comunica-lab');
await mkdir(path.join(cache, 'images'), {recursive: true});
await build({mode: 'isolated-lab', build: {outDir: path.join(cache, 'dist')}});
const lab = await start({persist: true});
console.log('Laboratório local: ' + lab.url + '/laboratorio');
console.log('Use apenas dados fictícios. Encerre com Ctrl+C.');
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {await lab.close(); process.exit(0);});
}
