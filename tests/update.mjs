// O teste v8→v9 ficou obsoleto. A cache atual usa o prefixo report-shell- e só apaga as suas entradas.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const sw = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'sw.js'), 'utf8');
if (!sw.includes("CACHE_PREFIX = 'report-shell-'") || !sw.includes('startsWith(CACHE_PREFIX)')) {
  console.error('FALHOU: SW não está limitado às caches report-shell-');
  process.exit(1);
}
if (!sw.includes('e.waitUntil(net')) {
  console.error('FALHOU: refresh de cache sem waitUntil');
  process.exit(1);
}
console.log('ok: SW atual limitado às próprias caches');
