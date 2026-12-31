// Uso: APP_PASSWORD=... node decrypt.mjs data.enc.json saida.json   (para a rotina mensal partir dos dados atuais)
// A saída fica com permissões 600. Não escrever o JSON em claro dentro do repositório.
import { readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { webcrypto as c } from 'node:crypto';
const [,, inp, out] = process.argv; const pw = process.env.APP_PASSWORD;
if (!pw || !inp || !out) { console.error('Faltam APP_PASSWORD (env) ou argumentos <data.enc.json> <saida.json>'); process.exit(2); }
const j = JSON.parse(readFileSync(inp, 'utf8')); const u = (s) => new Uint8Array(Buffer.from(s, 'base64'));
const km = await c.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
const key = await c.subtle.deriveKey({ name: 'PBKDF2', salt: u(j.salt), iterations: j.iter, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
try {
  const buf = Buffer.from(await c.subtle.decrypt({ name: 'AES-GCM', iv: u(j.iv) }, key, u(j.ct)));
  writeFileSync(out, buf, { mode: 0o600 });
  try { chmodSync(out, 0o600); } catch (e) {}
  console.log('OK: ' + out);
} catch { console.error('Palavra-passe errada ou ficheiro corrompido'); process.exit(1); }
