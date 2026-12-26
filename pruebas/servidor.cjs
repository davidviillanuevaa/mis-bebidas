// Servidor local que imita GitHub Pages (subcarpeta /mis-bebidas/). node pruebas/servidor.cjs [puerto]
const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
exports.servir = (puerto, cambiar = (f, d) => d) => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (!u.startsWith('/mis-bebidas/')) { r.writeHead(404); return r.end(); }
    const f = path.normalize(path.join(raiz, u.slice(13) || 'index.html'));
    if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' });
    r.end(cambiar(path.basename(f), fs.readFileSync(f)));
  }).listen(puerto, () => ok(s));
});
if (require.main === module) exports.servir(+process.argv[2] || 8080).then(() => console.log(`http://localhost:${process.argv[2] || 8080}/mis-bebidas/`));
