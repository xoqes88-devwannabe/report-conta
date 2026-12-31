// O layout antigo (#deck / #nav / dots) já não existe. A navegação atual é por separadores.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
console.log('nav-sync antigo removido; a navegação por separadores é coberta em tests/regressions.mjs');
const r = spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'run.mjs')], { stdio: 'inherit' });
process.exit(r.status || 0);
