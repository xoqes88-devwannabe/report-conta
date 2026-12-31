// Uso:
//   APP_PASSWORD=... node encrypt.mjs <data.json> <data.enc.json>
//   APP_PASSWORD=... node encrypt.mjs --change-password <data.json> <data.enc.json>
// AES-256-GCM, chave via PBKDF2-SHA256 (600k iterações).
// Por defeito reutiliza o salt e as iterações do data.enc.json já existente
// (a chave guardada no telemóvel continua a servir). Só gera um IV novo.
// --change-password (ou o alias --new-salt): salt novo. Obrigatório quando a
// palavra-passe muda; a sessão de 30 dias e o Face ID deixam de servir.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { webcrypto as c } from 'node:crypto';
const args = process.argv.slice(2);
const forceNew = args.includes('--new-salt') || args.includes('--change-password');
const rest = args.filter((a) => a !== '--new-salt' && a !== '--change-password');
const [inp, out] = rest;
const pw = process.env.APP_PASSWORD;
if (!pw || !inp || !out) {
  console.error('Faltam APP_PASSWORD (env) ou argumentos [--change-password] <data.json> <data.enc.json>');
  process.exit(2);
}
const ITER0 = 600000;
const b64 = (u) => Buffer.from(u).toString('base64');
const unb = (s) => new Uint8Array(Buffer.from(s, 'base64'));
let salt, iter = ITER0, reused = false;
if (!forceNew && existsSync(out)) {
  try {
    const prev = JSON.parse(readFileSync(out, 'utf8'));
    if (prev.salt && prev.iter) { salt = unb(prev.salt); iter = prev.iter; reused = true; }
  } catch (e) {}
}
if (!salt) salt = c.getRandomValues(new Uint8Array(16));
const iv = c.getRandomValues(new Uint8Array(12));
const km = await c.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
const key = await c.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const plain = new TextEncoder().encode(JSON.stringify(JSON.parse(readFileSync(inp, 'utf8'))));
const ct = await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
writeFileSync(out, JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) }));
if (reused) {
  console.log('OK: ' + out + ' (' + ct.byteLength + ' bytes cifrados, salt reutilizado). Se a palavra-passe mudou, volta a correr com --change-password.');
} else {
  console.log('OK: ' + out + ' (' + ct.byteLength + ' bytes cifrados, salt novo)');
}
