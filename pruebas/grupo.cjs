// Prueba de grupos con el servidor de verdad en local y dos móviles.
// Necesita wrangler y http_ece:  MODULOS=/ruta/node_modules node pruebas/grupo.cjs [capturas]
const { chromium } = require('playwright');
const { servir } = require('./servidor.cjs');
const { spawn } = require('child_process');
const http = require('http'), crypto = require('crypto'), path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert/strict');
const M = process.env.MODULOS || path.join(__dirname, '../servidor/node_modules'), ece = require(path.join(M, 'http_ece'));
const cap = process.argv[2], APP = 'http://localhost:8098/mis-bebidas/', API = 'http://localhost:8787', PUSH = 'http://localhost:9333';
const paso = (t) => console.log('ok  ', t), dormir = (ms) => new Promise((k) => setTimeout(k, ms));

(async () => {
  const estado = fs.mkdtempSync(path.join(os.tmpdir(), 'grupo-'));
  let wr, salida = '';
  const encender = async (noche) => {
    if (wr) { const f = new Promise((k) => wr.once('exit', k)); wr.kill(); await f; }
    wr = spawn(process.execPath, [path.join(M, 'wrangler/bin/wrangler.js'), 'dev', '--port', '8787', '--ip', '127.0.0.1', '--persist-to', estado, '--var', 'ORIGEN:http://localhost:8098', '--var', `PUSH_PRUEBAS:${PUSH}`, '--var', `NOCHE_PRUEBAS:${noche}`, '--var', 'ESPERA_PRUEBAS:1500'], { cwd: path.join(__dirname, '../servidor'), env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
    wr.stdout.on('data', (d) => { salida += d; }); wr.stderr.on('data', (d) => { salida += d; });
    for (let i = 0; ; i++) { try { if ((await fetch(API)).ok) break; } catch { /* arrancando */ } if (i > 60) throw new Error(`wrangler no arranca\n${salida}`); await dormir(500); }
  };
  // Receptor que hace de Apple: comprueba la firma VAPID y descifra como lo haría el móvil.
  const moviles = {}, recibidos = []; let estadoPush = 201;
  const crearMovil = (n) => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const auth = crypto.randomBytes(16); moviles[n] = { e, auth }; return { endpoint: `${PUSH}/${n}`, p256dh: e.getPublicKey('base64url'), auth: auth.toString('base64url') }; };
  const buzon = http.createServer((q, r) => { const t = []; q.on('data', (d) => t.push(d)); q.on('end', () => {
    try {
      const [, jwt, k] = q.headers.authorization.match(/^vapid t=(.+), k=(.+)$/), [a, b, f] = jwt.split('.'), pub = Buffer.from(k, 'base64url');
      const clave = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
      const m = moviles[q.url.slice(1)], c = JSON.parse(Buffer.from(b, 'base64url'));
      recibidos.push({ para: q.url.slice(1), firma: crypto.verify('sha256', Buffer.from(`${a}.${b}`), { key: clave, dsaEncoding: 'ieee-p1363' }, Buffer.from(f, 'base64url')), aud: c.aud, k, ...JSON.parse(ece.decrypt(Buffer.concat(t), { version: 'aes128gcm', privateKey: m.e, authSecret: m.auth })) });
    } catch (e) { recibidos.push({ error: e.message }); }
    r.writeHead(estadoPush); r.end();
  }); }).listen(9333);
  const web = await servir(8098, (f, d) => (f === 'config.js' ? Buffer.from(`export const SERVIDOR = '${API}';`) : f === 'index.html' ? Buffer.from(String(d).replace(/connect-src [^;]*;/, `connect-src 'self' ${API};`)) : d));
  let nav;
  const fin = async (c) => { await nav?.close(); wr.kill(); buzon.close(); web.closeAllConnections(); web.close(); await dormir(300); fs.rmSync(estado, { recursive: true, force: true }); process.exit(c); };
  try {
    await encender('2027-01-15');

    // --- API
    const api = async (m, r, c, g, origen = 'http://localhost:8098') => { const x = await fetch(API + '/grupos' + r, { method: m, headers: { origin: origen, 'content-type': 'application/json', ...(g ? { authorization: `Bearer ${g.id}.${g.clave}` } : {}) }, body: c && JSON.stringify(c) }); return { st: x.status, ...(await x.json()) }; };
    assert.equal((await api('POST', '', { nombre: 'x', apodo: 'y' }, null, 'https://otro.com')).st, 403);
    assert.equal((await api('POST', '', { nombre: '', apodo: 'y' })).st, 400); assert.equal((await api('POST', '', [])).st, 400);
    assert.equal((await api('POST', '/ABCDEFGHJK/entrar', { apodo: 'y' })).st, 404); assert.equal((await api('POST', '/ABCDEFGHJK/crear', { nombre: 'x', apodo: 'y' })).st, 404);
    const a = await api('POST', '', { nombre: 'Pruebas', apodo: 'Uno' }), c = `/${a.codigo}`; assert.match(a.codigo, /^[A-Z2-9]{10}$/);
    assert.equal((await api('POST', `${c}/entrar`, { apodo: 'uno' })).st, 409); const b = await api('POST', `${c}/entrar`, { apodo: 'Dos' }), z = await api('POST', `${c}/entrar`, { apodo: 'Tres' });
    assert.equal((await api('GET', c)).st, 401); assert.equal((await api('GET', c, null, { id: a.id, clave: b.clave })).st, 401);
    assert.equal((await api('PUT', `${c}/yo`, { suscripcion: { ...crearMovil('mal'), endpoint: 'https://malo.com/x' }, recibe: 'todas' }, b)).st, 400);
    await api('PUT', `${c}/yo`, { suscripcion: crearMovil('dos'), recibe: 'todas' }, b); await api('PUT', `${c}/yo`, { suscripcion: crearMovil('tres'), recibe: 'primera' }, z); await api('PUT', `${c}/yo`, { suscripcion: crearMovil('uno'), recibe: 'no' }, a);
    await api('PUT', `${c}/yo`, { totales: { hasta: '2027-01-10', mes: 4, anio: 4, sitios: 2, variedad: 1, racha: -5, secreto: 'x' } }, a);
    const v = await api('GET', c, null, b); assert.deepEqual(v.miembros[0], { id: a.id, apodo: 'Uno', totales: { hasta: '2027-01-10', mes: 4, anio: 4, sitios: 2, variedad: 1, racha: 0 } }); assert.ok(!JSON.stringify(v).match(/huella|suscripcion|clave/)); paso('servidor: permisos, validación y nada secreto en la respuesta');
    await api('PUT', `${c}/yo`, { totales: { hasta: '2027-01-10', mes: 4, anio: 4, sitios: 0, variedad: 1, racha: 1, detalle: { mes: { gasto: 1200, sinPrecio: 1, sitio: 'secreto', bebidas: [['Caña', 4, 'x'], [7, -1]] }, anio: 'mal' } } }, a);
    assert.deepEqual((await api('GET', c, null, b)).miembros[0].totales.detalle, { mes: { gasto: 1200, sinPrecio: 1, bebidas: [['Caña', 4], ['¿?', 0]] }, anio: { gasto: 0, sinPrecio: 0, bebidas: [] } });
    await api('PUT', `${c}/yo`, { totales: { hasta: '2027-01-10', mes: 4, anio: 4 } }, a); assert.ok(!('detalle' in (await api('GET', c, null, b)).miembros[0].totales)); paso('detalle: se valida y desaparece al dejar de enseñarlo');
    for (const [i, x] of ['Caña', 'Vermut ñ', 'Error'].entries()) await api('POST', `${c}/avisos`, { id: `x${i}`, bebida: x, noche: '2027-01-11' }, a);
    await api('DELETE', `${c}/avisos/x2`, null, a); await dormir(2600);
    assert.deepEqual(recibidos.map((r) => [r.para, r.texto, r.firma, r.aud, r.k === a.publica]).sort(), [['dos', 'Abre la noche con: Caña', true, PUSH, true], ['dos', 'Se ha pedido: Vermut ñ', true, PUSH, true], ['tres', 'Abre la noche con: Caña', true, PUSH, true]]); paso('avisos cifrados y firmados; «la primera» solo recibe una; deshacer lo cancela');
    estadoPush = 410; await api('POST', `${c}/avisos`, { id: 'y', bebida: 'Caña', noche: '2027-01-11' }, a); await dormir(2200); const n = recibidos.length; estadoPush = 201; await api('POST', `${c}/avisos`, { id: 'y2', bebida: 'Caña', noche: '2027-01-11' }, a); await dormir(2200); assert.equal(recibidos.length, n); paso('un móvil dado de baja se olvida');
    assert.equal((await api('DELETE', `${c}/miembros/${a.id}`, null, b)).st, 403); assert.equal((await api('DELETE', `${c}/miembros/${z.id}`, null, a)).st, 200); await api('DELETE', `${c}/yo`, null, a); assert.equal((await api('GET', c, null, b)).creo, true); await api('DELETE', `${c}/yo`, null, b); assert.equal((await api('POST', `${c}/entrar`, { apodo: 'x' })).st, 404); paso('quitar, salir y grupo vacío borrado');

    // --- dos móviles
    nav = await chromium.launch(); const errores = [];
    const movil = async (nombre) => {
      const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid', permissions: ['notifications'] }), p = await ctx.newPage();
      p.on('pageerror', (e) => errores.push(e.message)); p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
      const s = crearMovil(nombre);
      await p.addInitScript((s) => {
        Object.defineProperty(navigator, 'standalone', { get: () => true }); const d = (x) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)).buffer; let act = null;
        Notification.requestPermission = async () => 'granted'; Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); PushManager.prototype.getSubscription = async () => act;
        PushManager.prototype.subscribe = async (o) => { if (new Uint8Array(o.applicationServerKey).length !== 65) throw new Error('clave'); act = { endpoint: s.endpoint, options: { applicationServerKey: o.applicationServerKey.buffer }, getKey: (k) => d(k === 'auth' ? s.auth : s.p256dh), unsubscribe: async () => { act = null; return true; } }; return act; };
        navigator.share = async (o) => { window.compartido = o.text; };
      }, s);
      await p.clock.setFixedTime(new Date('2027-01-15T22:00:00+01:00')); await p.goto(APP); await p.locator('.cartel').first().waitFor(); return { ctx, p };
    };
    const A = 'data-a', t = (p, a, x = '') => p.locator(`[${A}="${a}"]${x}`), pie = (p, x) => p.locator('.h-pie button', { hasText: x }).tap(), aviso = (p, x) => p.locator('#aviso.visible', { hasText: x }).waitFor();
    const { ctx: c1, p: p1 } = await movil('m1'), { p: p2 } = await movil('m2');
    for (const id of ['cana', 'cana', 'vino']) await t(p1, 'apuntar', `[data-id="${id}"]`).tap(); await t(p2, 'apuntar', '[data-id="cana"]').tap();
    await p1.waitForFunction(() => document.querySelector('.n-num').textContent === '3');
    await p1.locator('#nav [data-k="grupo"]').tap(); if (cap) await p1.screenshot({ path: path.join(cap, 'g1.png') });
    await t(p1, 'hoja-grupo', '[data-crear]').tap(); await p1.fill('#f-grupo', 'Los <i>de siempre'); await p1.fill('#f-apodo', 'Marta'); if (cap) { await dormir(400); await p1.screenshot({ path: path.join(cap, 'g2.png') }); } await pie(p1, 'Crear'); await aviso(p1, 'Grupo creado');
    await t(p1, 'invitar').tap(); const cod = (await p1.evaluate(() => window.compartido)).match(/código: (\S+)/)[1];
    await p2.locator('#nav [data-k="grupo"]').tap(); await p2.locator('[data-a="hoja-grupo"]:not([data-crear])').tap(); await p2.fill('#f-codigo', 'AAAAA-AAAAA'); await p2.fill('#f-apodo', 'marta'); await pie(p2, 'Entrar'); await p2.locator('.error', { hasText: 'no existe' }).waitFor();
    await p2.fill('#f-codigo', cod.toLowerCase()); await pie(p2, 'Entrar'); await p2.locator('.error', { hasText: 'Ya hay alguien' }).waitFor(); await p2.fill('#f-apodo', 'Luis'); await t(p2, 'elige-detalle', '[data-v=""]').tap(); if (cap) { await dormir(400); await p2.screenshot({ path: path.join(cap, 'g2b.png') }); } await pie(p2, 'Entrar'); await aviso(p2, 'Ya estás en Los'); await p2.locator('.podio li', { hasText: 'Marta' }).waitFor();
    assert.equal(await p2.locator('.podio .r-val b').first().textContent(), '0'); paso('crear, invitar y entrar; la noche en curso no puntúa');
    await t(p2, 'recibe', '[data-k="todas"]').tap(); await aviso(p2, 'Avisos activados');
    recibidos.length = 0; await p1.locator('#nav [data-k="barra"]').tap(); await t(p1, 'apuntar', '[data-id="jager"]').tap(); await dormir(300); await t(p1, 'apuntar', '[data-id="cubata"]').tap(); await p1.locator('#aviso button', { hasText: 'Deshacer' }).tap(); await dormir(2600);
    assert.deepEqual(recibidos.map((r) => [r.para, r.titulo, r.texto]), [['m2', 'Marta', 'Abre la noche con: Jägerbomb']]); paso('Marta apunta y a Luis le llega; lo deshecho no');
    const deLuis = p2.locator('.podio li', { hasText: 'Marta' }).locator('b');
    await p2.locator('#nav [data-k="grupo"]').tap(); await dormir(800); assert.equal(await deLuis.textContent(), '0'); // aún es de noche
    await encender('2027-01-16'); // son más de las 6:00 y Marta no ha vuelto a abrir la app
    await p2.clock.setFixedTime(new Date('2027-01-16T12:00:00+01:00')); await p2.reload(); await p2.locator('#nav [data-k="grupo"]').tap(); await p2.locator('.podio li').first().filter({ hasText: 'Marta' }).locator('b', { hasText: '4' }).waitFor();
    assert.match(await p2.locator('.podio .yo').textContent(), /Luis.*1 bebida/); if (cap) { await dormir(500); await p2.screenshot({ path: path.join(cap, 'g3.png'), fullPage: true }); await t(p2, 'clase', '[data-k="variedad"]').tap(); assert.match(await p2.locator('.podio li').first().textContent(), /Marta3 distintas/); }
    await p2.setViewportSize({ width: 320, height: 568 }); assert.ok(await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); paso('a las 6:00 entra la noche en el ranking sin que nadie abra la app');
    await p2.setViewportSize({ width: 390, height: 844 }); await p2.locator('.podio li', { hasText: 'Marta' }).locator('button').tap(); let h = await p2.locator('.h-cuerpo').innerText();
    assert.match(h, /4\s+bebidas\s+17,00\s€\s+gastado\s+Caña\s+2\s+/); assert.match(h, /Vino|Copa de vino/); assert.match(h, /Jägerbomb\s+1/); if (cap) { await dormir(400); await p2.screenshot({ path: path.join(cap, 'g4.png') }); }
    await t(p2, 'persona-tipo', '[data-k="anio"]').tap(); assert.match(await p2.locator('.h-cuerpo').innerText(), /17,00/); await p2.locator('.h-cab button').tap();
    await p2.locator('.podio .yo button').tap(); assert.match(await p2.locator('.h-cuerpo').innerText(), /1\s+bebida[\s\S]*No enseñas al grupo/); await p2.locator('.h-cab button').tap(); paso('tocar un nombre: qué ha bebido y gastado, o que no lo enseña');
    await p1.clock.setFixedTime(new Date('2027-01-16T12:00:00+01:00')); await p1.reload(); await dormir(1200);
    const verLuis = async () => { await p1.locator('#nav [data-k="grupo"]').tap(); await dormir(900); await p1.locator('.podio li', { hasText: 'Luis' }).locator('button').tap(); const x = await p1.locator('.h-cuerpo').innerText(); if (cap) { await dormir(300); await p1.screenshot({ path: path.join(cap, 'g5.png') }); } await p1.locator('.h-cab button').tap(); return x; };
    assert.match(await verLuis(), /Luis no enseña/);
    await p2.evaluate(async () => { const D = await import('./js/datos.js'), a = (await D.cargar()).ajustes; delete a.grupo.detalle; await D.guardar({ ajustes: { grupo: a.grupo } }); }); await p2.reload(); await p2.locator('#notas .nota', { hasText: 'Novedad en tu grupo' }).waitFor(); if (cap) await p2.screenshot({ path: path.join(cap, 'g6.png') });
    await t(p2, 'detalle', '[data-k="1"]').first().tap(); await aviso(p2, 'ya puede ver'); await dormir(900); assert.match(await verLuis(), /3,00\s€\s+gastado\s+Caña\s+1/); assert.equal(await p2.locator('#notas .nota').count(), 0); paso('quien ya estaba en el grupo decide si lo enseña');
    await c1.setOffline(true); await p1.locator('#nav [data-k="barra"]').tap(); recibidos.length = 0; await t(p1, 'apuntar', '[data-id="cana"]').tap(); await p1.waitForFunction(() => document.querySelector('.n-num').textContent === '1'); await p1.locator('#nav [data-k="grupo"]').tap(); await p1.locator('.pie-nota', { hasText: 'no hay conexión' }).waitFor(); await c1.setOffline(false); await dormir(2800); assert.equal(recibidos.length, 1); paso('sin red se apunta igual y el aviso sale al volver');
    await t(p1, 'quitar-miembro').tap(); await pie(p1, 'Quitar'); await aviso(p1, 'ya no está'); await p2.locator('#nav [data-k="grupo"]').tap(); await aviso(p2, 'Ya no estás en el grupo'); await t(p1, 'salir-grupo').tap(); await pie(p1, 'Salir'); await aviso(p1, 'Has salido'); await p1.locator('#nav [data-k="barra"]').tap(); assert.equal(await p1.locator('.n-num').textContent(), '1'); paso('quitar y salir sin perder registros');
    assert.deepEqual(errores.filter((e) => !/ERR_INTERNET_DISCONNECTED|status of (401|404|409)/.test(e)), []); paso('sin errores');
    await fin(0);
  } catch (e) { console.error('FALLA', e, JSON.stringify(recibidos), salida.slice(-1500)); await fin(1); }
})();
