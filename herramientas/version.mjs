// Calcula la versión a partir del contenido y la escribe en sw.js.
// Uso: node herramientas/version.mjs           (escribe)
//      node herramientas/version.mjs --comprobar (falla si no está al día)
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const sw = readFileSync(raiz + 'sw.js', 'utf8');
const lista = [...sw.match(/ARCHIVOS = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((a) => a !== './');
const h = createHash('sha256').update(sw.replace(/VERSION = '[^']*'/, ''));
for (const a of lista) h.update(a).update(readFileSync(raiz + a));
const v = h.digest('hex').slice(0, 8);
const actual = sw.match(/VERSION = '([^']*)'/)[1];
if (process.argv.includes('--comprobar')) {
  if (actual !== v) { console.error(`sw.js tiene la versión ${actual} y debería ser ${v}`); process.exit(1); }
} else writeFileSync(raiz + 'sw.js', sw.replace(/VERSION = '[^']*'/, `VERSION = '${v}'`));
console.log('versión', v);
