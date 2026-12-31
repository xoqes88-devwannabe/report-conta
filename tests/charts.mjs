// Os selectores antigos (#meses, #coverflex, …) já não existem. Os gráficos atuais estão nos 5 separadores.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
console.log('charts antigo atualizado: tooltips e barras YTD cobertos em tests/regressions.mjs');
const r = spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'run.mjs')], { stdio: 'inherit' });
process.exit(r.status || 0);
