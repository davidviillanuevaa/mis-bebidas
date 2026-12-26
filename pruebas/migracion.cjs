// Un móvil con la versión anterior se actualiza sin perder nada. node pruebas/migracion.cjs [capturas]
const { chromium } = require('playwright'), { servir } = require('./servidor.cjs'), assert = require('assert/strict'), path = require('path');
(async () => {
  const s = await servir(8097), nav = await chromium.launch(), cap = process.argv[2], URL_ = 'http://localhost:8097/mis-bebidas/';
  const p = await (await nav.newContext({ viewport: { width: 393, height: 793 }, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' })).newPage(), errores = [];
  p.on('pageerror', (e) => errores.push(e.message)); await p.clock.setFixedTime(new Date('2027-01-15T22:00:00+01:00'));
  await p.goto(`${URL_}icons/icono-192.png`); // mismo origen, sin la app: se crea la base de datos v1 a mano
  await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('penultima', 1); q.onupgradeneeded = () => {
    const d = q.result, r = d.createObjectStore('registros', { keyPath: 'id' }), b = d.createObjectStore('bebidas', { keyPath: 'id' }); r.createIndex('noche', 'noche'); d.createObjectStore('ajustes', { keyPath: 'clave' }).put({ clave: 'limiteSemana', valor: 5 });
    [['cana', 'Caña', null, false], ['tercio', 'Tercio', 250, false], ['cubata', 'Cubata', null, true], ['x1', 'Vermut', null, false]].forEach(([id, nombre, precio, borrada], i) => b.put({ id, nombre, icono: 'cana', color: 'ambar', orden: i, precio, precios: {}, borrada }));
    r.put({ id: 'r1', bebida: 'cana', noche: '2027-01-14', hora: '22:00', cantidad: 2, precio: null, sitio: 'Bar', gente: [], creado: 1, tocado: 1 }); }; q.onsuccess = () => { q.result.close(); ok(); }; }));
  await p.goto(URL_); await p.locator('.cartel').first().waitFor();
  const bd = () => p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('penultima'); q.onsuccess = () => { const t = q.result.transaction(['registros', 'bebidas']), r = t.objectStore('registros').getAll(), b = t.objectStore('bebidas').getAll(); t.oncomplete = () => { q.result.close(); ok({ r: r.result, b: Object.fromEntries(b.result.map((x) => [x.id, x])) }); }; }; }));
  let d = await bd(); assert.equal(d.r.length, 1); assert.equal(d.r[0].precio, null);
  assert.deepEqual(['cana', 'tercio', 'cubata', 'x1', 'previa', 'cigarro', 'jager'].map((k) => d.b[k].precio), [300, 250, 700, null, 150, 32, 800]); assert.equal(d.b.discoteca, undefined); assert.equal(d.b.x1.nombre, 'Vermut'); assert.equal(d.b.cubata.borrada, true); console.log('ok   actualiza precios vacíos, respeta los tuyos y no toca registros');
  const t = (id) => p.locator(`#vista [data-a="apuntar"][data-id="${id}"]`), n = () => p.locator('.n-num').textContent();
  assert.equal(await t('cigarro').locator('.c-pre').textContent(), '0,32\u00a0€'); assert.match(await t('previa').locator('.c-pre').textContent(), /1,50/);
  await t('cigarro').tap(); await p.locator('.t-total', { hasText: '1 cigarro' }).waitFor(); assert.equal(await n(), '0'); await t('cigarro').tap(); await p.locator('.t-total', { hasText: '2 cigarros' }).waitFor(); assert.match(await p.locator('.t-total b').textContent(), /0,64/);
  await p.waitForTimeout(400); await p.evaluate(() => scrollTo(0, 0)); const [aviso, ultimo] = await Promise.all([p.locator('#aviso').boundingBox(), t('cigarro').boundingBox()]); assert.ok(ultimo.y + ultimo.height <= aviso.y, `el aviso tapa la última fila: ${ultimo.y + ultimo.height} > ${aviso.y}`);
  await t('previa').tap(); await p.locator('.t-total', { hasText: '1 bebida y 2 cigarros' }).waitFor(); assert.equal(await n(), '1'); assert.match(await p.locator('.limite').textContent(), /Semana 3 de 5/);
  await p.waitForTimeout(500); if (cap) await p.screenshot({ path: path.join(cap, 'm1.png') });
  await p.locator('#nav [data-k="resumen"]').tap(); assert.equal(await p.locator('.grande b').textContent(), '3'); assert.match(await p.locator('.cifras').textContent(), /2cigarros, 0,64/); assert.doesNotMatch(await p.locator('#ranking').textContent(), /Cigarro/); if (cap) { await p.waitForTimeout(6500); await p.screenshot({ path: path.join(cap, 'm2.png') }); }
  await p.locator('#nav [data-k="calendario"]').tap(); assert.equal(await p.locator('.dia.hoy b').textContent(), '1'); await p.locator('#nav [data-k="logros"]').tap(); assert.match(await p.locator('.letreros').first().textContent(), /3 de 10/); console.log('ok   el cigarro suma al gasto pero no cuenta como bebida');
  await p.locator('#nav [data-k="barra"]').tap(); await p.locator('.rotulo [data-k="ajustes"], #nav [data-k="ajustes"]').first().tap(); await p.locator('[data-a="editar-bebida"]', { hasText: 'Cigarro' }).tap(); assert.equal(await p.inputValue('#f-precio'), '0,32'); if (cap) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(cap, 'm3.png') }); }
  await p.fill('#f-precio', '0,35'); await p.locator('.h-pie button', { hasText: 'Guardar' }).tap(); await p.locator('#aviso.visible', { hasText: 'Guardado' }).waitFor(); d = await bd(); assert.equal(d.b.cigarro.precio, 35); assert.equal(d.b.cigarro.aparte, true); await p.reload(); d = await bd(); assert.equal(d.r.length, 4); assert.equal(d.b.cigarro.precio, 35); assert.deepEqual(errores, []); console.log('ok   el precio se puede cambiar y se conserva');
  // desde la v2 (previa a 0 €) y desde la v3 (con copa discoteca y un registro suyo)
  for (const ver of [2, 3]) {
    const q = await (await nav.newContext()).newPage();
    await q.goto(`${URL_}icons/icono-192.png`);
    await q.evaluate((ver) => new Promise((ok) => { const r = indexedDB.open('penultima', ver); r.onupgradeneeded = () => {
      const d = r.result, reg = d.createObjectStore('registros', { keyPath: 'id' }), b = d.createObjectStore('bebidas', { keyPath: 'id' }); d.createObjectStore('ajustes', { keyPath: 'clave' });
      reg.put({ id: 'r1', bebida: ver === 3 ? 'discoteca' : 'previa', noche: '2026-12-26', hora: '22:00', cantidad: 1, precio: 0, sitio: '', gente: [], creado: 1, tocado: 1 });
      [['cana', 280], ['chupito', null], ['previa', 0], ['cigarro', 32.5], ...(ver === 3 ? [['discoteca', 900]] : [])].forEach(([id, precio], i) => b.put({ id, nombre: id, icono: 'cana', color: 'ambar', orden: i, precio, precios: {}, borrada: false }));
    }; r.onsuccess = () => { r.result.close(); ok(); }; }), ver);
    await q.goto(URL_); await q.locator('.cartel[data-id="cigarro"]').waitFor(); assert.equal(await q.locator('.cartel[data-id="discoteca"]').count(), 0);
    const v = await q.evaluate(() => new Promise((ok) => { const r = indexedDB.open('penultima'); r.onsuccess = () => { const t = r.result.transaction(['registros', 'bebidas']), a = t.objectStore('registros').getAll(), b = t.objectStore('bebidas').getAll(); t.oncomplete = () => ok({ r: a.result, b: Object.fromEntries(b.result.map((x) => [x.id, x.precio])) }); }; }));
    assert.equal(v.r.length, 1); assert.equal(v.r[0].precio, 0); assert.deepEqual([v.b.cana, v.b.chupito, v.b.previa, v.b.cigarro], [280, null, ver === 2 ? 150 : 0, 32]); // en la v3, un 0 lo has puesto tú
  }
  console.log('ok   desde versiones anteriores: cigarro a 0,32 € y copa discoteca fuera de la barra, registros intactos');
  await nav.close(); s.closeAllConnections(); s.close();
})().catch((e) => { console.error('FALLA', e); process.exit(1); });
