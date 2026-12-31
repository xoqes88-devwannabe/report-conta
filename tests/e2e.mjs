// E2E com dados sintéticos. Uso: node tests/e2e.mjs [baseUrl]
// Sem baseUrl, usa tests/run.mjs.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = dirname(fileURLToPath(import.meta.url));
if (!process.argv[2]) {
  const r = spawnSync(process.execPath, [join(dir, 'run.mjs')], { stdio: 'inherit' });
  process.exit(r.status || 0);
}
const r = spawnSync(process.execPath, [join(dir, 'regressions.mjs'), process.argv[2], process.env.APP_PASSWORD || 'teste-sintetico-nao-usar'], { stdio: 'inherit' });
process.exit(r.status || 0);
