// Conecta la app con el servidor de grupos: node herramientas/servidor.mjs https://la-penultima.TU-CUENTA.workers.dev
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const raiz = fileURLToPath(new URL('..', import.meta.url));
const o = new URL(process.argv[2]);
if (o.protocol !== 'https:') throw new Error('Tiene que ser https');
const cambia = (f, a, b) => { const s = readFileSync(raiz + f, 'utf8'); if (!a.test(s)) throw new Error(`No encuentro dónde cambiar ${f}`); writeFileSync(raiz + f, s.replace(a, b)); };
cambia('js/config.js', /SERVIDOR = '[^']*'/, `SERVIDOR = '${o.origin}'`);
cambia('index.html', /connect-src [^;]*;/, `connect-src 'self' ${o.origin};`);
await import('./version.mjs');
