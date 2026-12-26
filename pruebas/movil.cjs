// Prueba completa en tamaño móvil. node pruebas/movil.cjs [carpeta-de-capturas]
const { chromium } = require('playwright');
const { servir } = require('./servidor.cjs');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert/strict');
const cap = process.argv[2], URL_ = 'http://localhost:8099/mis-bebidas/';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

(async () => {
  let nueva = false, vivo = await servir(8099, (f, d) => (nueva && f === 'sw.js' ? Buffer.from(String(d).replace(/VERSION = '[^']*'/, "VERSION = 'nueva123'")) : d));
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'penultima-'));
  const opts = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid', userAgent: UA, acceptDownloads: true };
  let ctx = await chromium.launchPersistentContext(perfil, opts), p;
  const errores = [], externas = [];
  const pagina = async (fecha) => {
    p = ctx.pages()[0] || await ctx.newPage();
    p.on('pageerror', (e) => errores.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    p.on('request', (r) => !r.url().startsWith(URL_) && !/^(data|blob):/.test(r.url()) && externas.push(r.url()));
    await p.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { get: () => !window.name.includes('safari') }); navigator.canShare = () => false; });
    await reloj(fecha);
  };
  const reloj = (f) => p.clock.setFixedTime(new Date(f));
  const foto = async (n, full = false) => { if (!cap) return; await p.waitForTimeout(700); await p.screenshot({ path: path.join(cap, `${n}.png`), fullPage: full }); };
  const a = (x) => `[data-a="${x}"]`;
  const cartel = (id) => p.locator(`#vista ${a('apuntar')}[data-id="${id}"]`);
  const num = () => p.locator('.n-num').textContent();
  const ir = async (k) => { // Ajustes está en la barra inferior o, con grupos, en el engranaje de la portada
    if (k === 'ajustes' && !(await p.locator('#nav [data-k="ajustes"]').count())) { await p.locator('#nav [data-k="barra"]').tap(); return p.locator('.rotulo [data-k="ajustes"]').tap(); }
    return p.locator(`#nav [data-k="${k}"]`).tap();
  };
  const pie = (t) => p.locator('.h-pie button', { hasText: t }).tap();
  const aviso = (t) => p.locator('#aviso.visible', { hasText: t }).waitFor();
  const espera = async (n) => p.waitForFunction((x) => document.querySelector('.n-num')?.textContent === x, String(n));
  const bd = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('penultima'); r.onsuccess = () => { const q = r.result.transaction('registros').objectStore('registros').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }));
  const sinDesborde = async (donde) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `desborde horizontal en ${donde}`);
  const paso = (t) => console.log('ok  ', t);

  // --- primer arranque, en pruebas de 2026
  await pagina('2026-12-26T22:15:00+01:00');
  await p.goto(URL_); await cartel('cana').waitFor(); await sinDesborde('barra');
  assert.equal(await p.locator(`#vista .carteles ${a('apuntar')}`).count(), 8);
  await foto('01-barra-vacia');
  await cartel('cana').tap(); await espera(1); await aviso('Caña en la cuenta');
  await p.locator('#logro.visible', { hasText: 'Se abre la barra' }).waitFor(); await foto('02-un-toque');
  await p.locator('#aviso button', { hasText: 'Deshacer' }).tap(); await espera(0); assert.equal((await bd()).length, 0);
  paso('un toque suma 1 con aviso y logro; deshacer lo quita');

  // toques muy rápidos
  await Promise.all([1, 2, 3, 4, 5].map(() => cartel('tercio').dispatchEvent('click'))); await espera(5);
  assert.equal((await bd()).length, 5); paso('cinco toques seguidos, cinco registros');

  // --- detalles y memoria de precio, sitio y gente
  await p.locator('#aviso button', { hasText: 'Detalles' }).tap();
  await p.fill('#f-precio', '2,50'); await p.fill('#f-sitio', 'Bar Pepe'); await p.fill('#f-gente', 'Ana'); await p.locator(a('mas-gente')).tap(); await p.fill('#f-gente', 'Luis');
  await p.locator(a('paso')).nth(1).tap(); assert.equal(await p.inputValue('#f-gente'), 'Luis');
  await foto('03-detalles'); await sinDesborde('detalles'); await pie('Guardar'); await aviso('Corregido');
  let r = (await bd()).find((x) => x.cantidad === 2);
  assert.deepEqual([r.precio, r.sitio, r.gente], [250, 'Bar Pepe', ['Ana', 'Luis']]);
  await reloj('2026-12-26T22:16:00+01:00'); await cartel('tercio').tap(); await espera(7); r = (await bd()).sort((x, y) => y.creado - x.creado)[0];
  assert.deepEqual([r.precio, r.sitio, r.gente], [250, 'Bar Pepe', ['Ana', 'Luis']]); paso('el siguiente toque recuerda precio, sitio y compañía');
  await cartel('cana').tap(); await p.locator('#aviso button', { hasText: 'Detalles' }).tap(); await p.fill('#f-precio', 'gratis'); await pie('Guardar');
  await p.locator('.error', { hasText: 'Ese precio no vale' }).waitFor(); await p.fill('#f-precio', ''); await p.fill('#f-hora', '23:50'); await pie('Guardar');
  await p.locator('.error', { hasText: 'aún no han llegado' }).waitFor(); await p.keyboard.press('Escape'); paso('avisa de precios mal escritos y horas futuras');

  // --- corte de las 6:00
  await reloj('2026-12-27T03:30:00+01:00'); await p.reload(); await espera(8); assert.match(await p.locator('.n-fecha').textContent(), /sábado, 26/);
  await cartel('jager').tap(); await espera(9); r = (await bd()).find((x) => x.bebida === 'jager'); assert.deepEqual([r.noche, r.hora], ['2026-12-26', '03:30']);
  await foto('04-barra-llena', true);
  await reloj('2026-12-27T06:01:00+01:00'); await p.reload(); await espera(0); paso('las 03:30 cuentan para la noche anterior; a las 6:00 empieza otra');

  // --- bebidas: crear, editar, borrar
  await p.locator(a('nueva-bebida')).tap(); await p.fill('#f-nombre', '<b>Vermut</b>'); await p.fill('#f-precio', '3'); await p.locator('[data-v="balon"]').tap(); await p.locator('[data-v="crema"]').tap(); await foto('05-crear-bebida'); await pie('Guardar');
  await p.locator('.cartel', { hasText: '<b>Vermut</b>' }).tap(); await espera(1);
  await ir('ajustes'); await p.locator(a('editar-bebida'), { hasText: 'Vermut' }).tap(); await p.fill('#f-nombre', 'Vermut'); await pie('Guardar'); await aviso('Guardado');
  await p.locator(a('editar-bebida'), { hasText: 'Vermut' }).tap(); await p.locator(a('mover-bebida')).first().tap(); await aviso('puesto 8'); await pie('Borrar'); await aviso('Lo que ya tenías apuntado se queda');
  await ir('barra'); assert.equal(await p.locator('.cartel', { hasText: 'Vermut' }).count(), 0); assert.match(await p.locator('#ticket').textContent(), /Vermut/);
  await p.locator(a('nueva-bebida')).tap(); await p.fill('#f-nombre', 'vermut'); await pie('Guardar'); await p.locator('.cartel', { hasText: 'vermut' }).waitFor();
  assert.equal(await p.locator('.cartel.on', { hasText: 'vermut' }).count(), 1); paso('crear, editar, mover, borrar y recuperar bebidas sin perder historial');

  // --- días pasados
  await p.locator(a('hoja-dia')).tap(); await p.locator('.minis button').first().waitFor();
  await p.locator(a('cerrar-hoja')).last().tap(); await ir('calendario');
  await p.locator('.dia[data-noche="2026-12-20"]').tap(); await p.locator('.minis [data-id="vino"]').tap(); await p.locator('.hoja .linea').waitFor(); await foto('06-dia-pasado');
  await p.locator('#aviso button', { hasText: 'Deshacer' }).tap(); await p.locator('.hoja .vacio').waitFor();
  await pie('Añadir con detalles'); await p.locator('[data-a="chip-bebida"][data-v="cubata"]').tap(); await p.fill('#f-precio', '8'); await p.fill('#f-hora', '01:30'); await p.locator('#pista-hora', { hasText: 'lunes, 21' }).waitFor(); await pie('Guardar');
  await p.locator('.hoja .linea', { hasText: 'Cubata' }).tap(); await pie('Borrar'); await p.locator('.hoja .vacio').waitFor(); await p.locator('#aviso button', { hasText: 'Deshacer' }).tap(); await p.locator('.hoja .linea', { hasText: 'Cubata' }).waitFor();
  await p.keyboard.press('Escape'); assert.equal(await p.locator('.dia[data-noche="2026-12-20"] b').textContent(), '1'); paso('añadir, corregir y borrar en días pasados');

  // --- calendario
  assert.equal(await p.locator('.dias-sem span').first().textContent(), 'L'); assert.equal(await p.locator('.dias > span').count(), 1); // 1 dic 2026 es martes
  assert.match(await p.locator('.dia.hoy').getAttribute('data-noche'), /2026-12-27/); assert.ok(await p.locator('.dia[data-noche="2026-12-26"].n4').count());
  await sinDesborde('calendario'); await foto('07-calendario'); paso('calendario en lunes, abierto en hoy y coloreado');

  // --- límites
  await ir('barra'); await p.locator(a('hoja') + '[data-hoja="limites"]').tap(); await p.fill('#f-ls', '0'); await pie('Guardar'); await p.locator('.error', { hasText: 'mayor que 0' }).waitFor();
  await p.fill('#f-ls', '11'); await p.fill('#f-lm', '60'); await pie('Guardar'); await p.locator('.limite.cerca', { hasText: 'Queda 1' }).waitFor();
  await cartel('vino').tap(); await aviso('Has llegado a tu límite semanal: 11'); await cartel('vino').tap(); await aviso('Has pasado tu límite semanal de 11'); await p.locator('.limite.pasado', { hasText: 'Te has pasado por 1' }).waitFor(); await foto('08-limite'); paso('límites y barra de aviso');

  // --- resumen y logros
  await ir('resumen'); assert.equal(await p.locator('.grande b').textContent(), '12'); await sinDesborde('resumen'); await foto('09-resumen-semana', true);
  await p.locator(a('tipo') + '[data-k="mes"]').tap(); assert.equal(await p.locator('.grande b').textContent(), '13'); await p.locator('[data-k="sitio"]').tap(); assert.match(await p.locator('#ranking').textContent(), /Bar Pepe/); await sinDesborde('mes'); await foto('10-resumen-mes', true);
  await p.locator(a('tipo') + '[data-k="anio"]').tap(); assert.equal(await p.locator('.grafico button').count(), 13); await foto('11-resumen-anio');
  await ir('logros'); assert.ok(await p.locator('.letreros .on').count() >= 2); await sinDesborde('logros'); await foto('12-logros', true); await ir('ajustes'); await sinDesborde('ajustes'); await foto('13-ajustes', true); paso('resumen, ranking y logros');

  // --- copia: exportar, importar
  const antes = (await bd()).length;
  const [baja] = await Promise.all([p.waitForEvent('download'), p.locator(a('exportar')).tap()]); const copia = path.join(perfil, 'copia.json'); await baja.saveAs(copia); await aviso('Copia lista');
  assert.equal(JSON.parse(fs.readFileSync(copia)).registros.length, antes);
  await p.setInputFiles('#archivo', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); await aviso('no es una copia'); assert.equal((await bd()).length, antes);
  await p.setInputFiles('#archivo', copia); await foto('14-importar'); await p.locator('[data-modo="juntar"]').tap(); await aviso('0 registros añadidos'); assert.equal((await bd()).length, antes); paso('exportar e importar sin duplicar; rechaza archivos ajenos');

  // --- sin conexión: servidor apagado de verdad y navegador reiniciado
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400);
  await ctx.close(); vivo.closeAllConnections(); await new Promise((k) => vivo.close(k));
  ctx = await chromium.launchPersistentContext(perfil, opts); await pagina('2026-12-28T21:00:00+01:00');
  await p.goto(URL_); await cartel('cana').waitFor(); assert.equal((await bd()).length, antes); await cartel('chupito').tap(); await espera(1); await p.reload(); await espera(1);
  assert.ok(await p.evaluate(() => document.fonts.check('20px "Tilt Neon"') && [...document.fonts].some((f) => f.family.includes('Tilt') && f.status === 'loaded')));
  for (const k of ['calendario', 'resumen', 'logros', 'ajustes', 'barra']) await ir(k); paso('sin conexión: abre, apunta, recarga y conserva todo');

  // --- actualización
  nueva = true; vivo = await servir(8099, (f, d) => (f === 'sw.js' ? Buffer.from(String(d).replace(/VERSION = '[^']*'/, "VERSION = 'nueva123'")) : d));
  await p.reload(); await p.locator(a('actualizar')).waitFor(); await Promise.all([p.waitForNavigation(), p.locator(a('actualizar')).tap()]); await espera(1);
  await ir('ajustes'); await p.locator('.quietas', { hasText: 'nueva123' }).waitFor(); assert.equal((await bd()).length, antes + 1); assert.deepEqual(await p.evaluate(() => caches.keys()), ['penultima-nueva123']); paso('actualizar la app conserva todos los registros');

  // --- 2027: recordatorio y borrar pruebas
  await reloj('2027-01-28T21:00:00+01:00'); await p.reload(); await ir('barra'); await p.locator('.nota', { hasText: 'Toca copia' }).waitFor(); await foto('15-recordatorio'); await p.locator(a('posponer-copia')).tap(); await p.locator('.nota').waitFor({ state: 'detached' });
  await cartel('cana').tap(); await espera(1);
  await ir('logros'); assert.ok(await p.locator('.letreros .on').count() >= 3); // lo de diciembre sigue en enero
  await ir('resumen'); await p.locator(a('tipo') + '[data-k="anio"]').tap(); assert.match(await p.locator('.cifras').textContent(), /30de 33 días sin beber/); assert.match(await p.locator('.panel', { hasText: 'Racha bebiendo' }).textContent(), /\d+racha actual\d+racha más larga/); 
  await ir('ajustes'); await p.locator(a('borrar-pruebas')).tap(); await foto('16-borrar-pruebas'); await pie('Cancelar'); assert.equal((await bd()).length, antes + 2);
  await p.locator(a('borrar-pruebas')).tap(); await pie('Borrar'); await aviso('Pruebas borradas'); r = await bd(); assert.equal(r.length, antes + 1); assert.ok(r.every((x) => x.noche >= '2026-12-26')); await p.reload(); assert.equal((await bd()).length, antes + 1); assert.ok(await p.locator('.cartel').count() > 8); paso('recordatorio mensual; lo del 26 de diciembre en adelante no se borra ni se reinicia');
  await ir('ajustes'); await p.setInputFiles('#archivo', copia); await p.locator('[data-modo="sustituir"]').tap(); await pie('Sustituir'); await aviso('Copia restaurada'); assert.equal((await bd()).length, antes); paso('restaurar copia completa');

  // --- móvil pequeño y aviso de instalación en Safari
  await p.setViewportSize({ width: 320, height: 568 }); for (const k of ['barra', 'calendario', 'resumen', 'logros', 'ajustes']) { await ir(k); await sinDesborde(`${k} a 320px`); }
  await ir('barra'); await foto('17-pequeno'); await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => { window.name = 'safari'; }); await p.reload(); await p.locator('.nota', { hasText: 'Instálame antes' }).waitFor(); await p.locator('.nota ' + a('hoja')).tap(); await foto('18-instalar'); paso('cabe en 320px y avisa de instalar si se abre en Safari');

  assert.deepEqual(errores.filter((e) => !/ERR_CONNECTION_REFUSED|ERR_FAILED/.test(e)), []); assert.deepEqual(externas, []); paso('sin errores y sin conexiones a terceros');
  await ctx.close(); vivo.closeAllConnections(); vivo.close(); fs.rmSync(perfil, { recursive: true, force: true });
})().catch((e) => { console.error('FALLA', e); process.exit(1); });
