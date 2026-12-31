// Testes dos scripts de publicação, cifra e ficheiros temporários (dados sintéticos).
import { execSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync, statSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeSynthetic, TEST_PASSWORD } from './synthetic.mjs';

const APP = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const fails = [];
function ok(cond, msg) { if (!cond) fails.push(msg); else console.log('ok:', msg); }

const dir = mkdtempSync(join(tmpdir(), 'gastos-scripts-'));
const repo = join(dir, 'repo');
mkdirSync(repo);
for (const f of ['encrypt.mjs', 'decrypt.mjs', 'update.sh', '.gitignore']) cpSync(join(APP, f), join(repo, f));
writeFileSync(join(repo, 'data.enc.json'), readFileSync(join(APP, 'data.enc.json')));
execSync('git init -q && git config user.email t@t && git config user.name t && git add data.enc.json encrypt.mjs decrypt.mjs update.sh .gitignore && git commit -qm init', { cwd: repo });

const plain = join(dir, 'plain.json');
writeFileSync(plain, JSON.stringify(makeSynthetic({ months: 3 })), { mode: 0o600 });
const env = { ...process.env, APP_PASSWORD: TEST_PASSWORD };

// encrypt reutiliza salt por defeito
const encOut = join(dir, 'out.enc.json');
cpSync(join(repo, 'data.enc.json'), encOut);
const before = JSON.parse(readFileSync(encOut, 'utf8'));
let r = spawnSync('node', ['encrypt.mjs', plain, encOut], { env, encoding: 'utf8' });
ok(r.status === 0, 'encrypt.mjs corre');
const afterReuse = JSON.parse(readFileSync(encOut, 'utf8'));
ok(afterReuse.salt === before.salt, 'sem --change-password o salt mantém-se');
ok(/change-password/.test(r.stdout), 'encrypt avisa que mudança de password exige --change-password');

r = spawnSync('node', ['encrypt.mjs', '--change-password', plain, encOut], { env, encoding: 'utf8' });
ok(r.status === 0, 'encrypt --change-password corre');
const afterNew = JSON.parse(readFileSync(encOut, 'utf8'));
ok(afterNew.salt !== afterReuse.salt, '--change-password gera salt novo');

r = spawnSync('node', ['encrypt.mjs', '--new-salt', plain, encOut], { env, encoding: 'utf8' });
ok(r.status === 0, 'alias --new-salt continua a funcionar');

// decrypt permissões 600 e recusa de password errada
const decOut = join(dir, 'decoded.json');
r = spawnSync('node', ['decrypt.mjs', encOut, decOut], { env, encoding: 'utf8' });
ok(r.status === 0 && existsSync(decOut), 'decrypt.mjs escreve a saída');
ok((statSync(decOut).mode & 0o777) === 0o600, 'saída decifrada fica com permissões 600');
r = spawnSync('node', ['decrypt.mjs', encOut, join(dir, 'nope.json')], { env: { ...env, APP_PASSWORD: 'errada' }, encoding: 'utf8' });
ok(r.status !== 0, 'password errada falha a decifragem');

// update.sh recusa JSON dentro do repo
const inside = join(repo, 'data.json');
writeFileSync(inside, JSON.stringify(makeSynthetic({ months: 2 })));
r = spawnSync('bash', ['./update.sh', inside, 'nao deve publicar'], { cwd: repo, env, encoding: 'utf8' });
ok(r.status !== 0 && /fora do repositório/.test(r.stderr + r.stdout), 'update.sh recusa JSON dentro do repositório');

// update.sh só adiciona data.enc.json
writeFileSync(join(repo, 'leak.json'), '{"nao":"commitar"}');
writeFileSync(join(repo, 'notes.txt'), 'nao commitar');
r = spawnSync('bash', ['./update.sh', plain, 'dados sinteticos'], { cwd: repo, env, encoding: 'utf8' });
ok(r.status === 0, 'update.sh publica a partir de JSON fora do repo');
const committed = execSync('git show --name-only --pretty=format: HEAD', { cwd: repo, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
ok(committed.length === 1 && committed[0] === 'data.enc.json', 'o commit só inclui data.enc.json: ' + committed.join(','));
ok(!existsSync('/tmp/.gastos-check.json'), 'não deixa /tmp/.gastos-check.json');

// .gitignore cobre data.json em qualquer pasta
const ign = readFileSync(join(APP, '.gitignore'), 'utf8');
ok(/data\.json/.test(ign) && /\*\*\/data\.json/.test(ign), '.gitignore ignora data.json também em subpastas');

rmSync(dir, { recursive: true, force: true });
rmSync(decOut, { force: true });

if (fails.length) {
  console.error('FALHAS scripts:\n- ' + fails.join('\n- '));
  process.exit(1);
}
console.log('scripts ok');
