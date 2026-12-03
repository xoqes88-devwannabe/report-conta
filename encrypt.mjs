// Uso: APP_PASSWORD=... node encrypt.mjs <data.json> <data.enc.json>
// AES-256-GCM, chave via PBKDF2-SHA256 (600k iterações), salt e IV aleatórios.
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto as c } from 'node:crypto';
const [,, inp, out] = process.argv;
const pw = process.env.APP_PASSWORD;
if (!pw || !inp || !out) { console.error('Faltam APP_PASSWORD (env) ou argumentos <data.json> <data.enc.json>'); process.exit(2); }
const ITER = 600000;
const b64 = (u) => Buffer.from(u).toString('base64');
const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
const km = await c.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
const key = await c.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const plain = new TextEncoder().encode(JSON.stringify(JSON.parse(readFileSync(inp, 'utf8'))));
const ct = await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
writeFileSync(out, JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) }));
console.log('OK: ' + out + ' (' + ct.byteLength + ' bytes cifrados)');
