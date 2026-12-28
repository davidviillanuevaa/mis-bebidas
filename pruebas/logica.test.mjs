// node --test pruebas/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/fechas.js';
import * as C from '../js/calculos.js';
import { evaluar, TODOS } from '../js/logros.js';
import { leerCopia, crearCopia, DE_SERIE } from '../js/datos.js';

let n = 0;
const r = (noche, x = {}) => ({ id: `r${++n}`, bebida: 'cana', noche, hora: '22:00', cantidad: 1, precio: null, sitio: '', gente: [], creado: n, tocado: n, ...x });

test('antes de las 6:00 cuenta para la noche anterior', () => {
  assert.equal(F.nocheDe('2027-01-02', '05:59'), '2027-01-01');
  assert.equal(F.nocheDe('2027-01-02', '06:00'), '2027-01-02');
  assert.equal(F.nocheDe('2027-01-01', '01:00'), '2026-12-31');
  assert.equal(F.nocheDe('2027-03-01', '00:00'), '2027-02-28');
  assert.equal(F.fechaReal('2027-02-28', '01:30'), '2027-03-01');
  assert.ok(F.momento(r('2027-01-01', { hora: '01:30' })) > F.momento(r('2027-01-01', { hora: '23:00' })));
});
test('semanas en lunes, meses y años', () => {
  assert.deepEqual(F.periodo('semana', '2027-01-01'), { desde: '2026-12-28', hasta: '2027-01-03' });
  assert.deepEqual(F.periodo('semana', '2027-03-28'), { desde: '2027-03-22', hasta: '2027-03-28' }); // cambio de hora
  assert.deepEqual(F.periodo('mes', '2027-02-10'), { desde: '2027-02-01', hasta: '2027-02-28' });
  assert.equal(F.moverPeriodo('mes', '2027-01-31', 1), '2027-02-01');
  assert.equal(F.moverPeriodo('semana', '2027-01-06', -1), '2026-12-28');
  assert.equal(F.esFecha('2027-02-30'), false);
});
test('totales y gasto', () => {
  assert.deepEqual(C.totales([r('2027-01-01', { cantidad: 3, precio: 180 }), r('2027-01-02')]), { unidades: 4, centimos: 540, sinPrecio: 1 });
});
test('rachas: días seguidos bebiendo; hoy suma si hay algo y no corta hasta que acaba', () => {
  const regs = ['03', '04', '05', '07', '08'].map((d) => r(`2027-01-${d}`));
  assert.deepEqual(C.rachas(regs, '2027-01-01', '2027-01-08'), { secos: 3, cerrados: 7, actual: 2, larga: 3 }); // hoy ya hay algo
  assert.deepEqual(C.rachas(regs, '2027-01-01', '2027-01-09'), { secos: 3, cerrados: 8, actual: 2, larga: 3 }); // hoy aún no: sigue viva
  assert.deepEqual(C.rachas(regs, '2027-01-01', '2027-01-10'), { secos: 4, cerrados: 9, actual: 0, larga: 3 }); // pasó una noche sin beber
  assert.deepEqual(C.rachas([r('2027-01-01', { cantidad: 9 })], '2027-01-01', '2027-01-01'), { secos: 0, cerrados: 0, actual: 1, larga: 1 });
  assert.deepEqual(C.rachas([], '2027-01-01', '2027-01-01'), { secos: 0, cerrados: 0, actual: 0, larga: 0 });
});
test('los días sin beber del periodo no cuentan futuros ni días de antes de empezar', () => {
  const x = C.rachas([r('2027-02-02')], '2027-01-01', '2027-02-05', '2027-02-01', '2027-02-28');
  assert.equal(x.cerrados, 4); assert.equal(x.secos, 3);
});
test('la temporada 2027 empieza el 26 de diciembre y no se corta en enero', () => {
  assert.deepEqual(F.periodo('anio', '2026-12-28'), { desde: '2026-12-26', hasta: '2027-12-31' }); assert.deepEqual(F.periodo('anio', '2027-06-01'), F.periodo('anio', '2026-12-26'));
  assert.deepEqual(F.periodo('anio', '2026-12-25'), { desde: '2026-01-01', hasta: '2026-12-25' }); assert.deepEqual(F.periodo('anio', '2028-01-01'), { desde: '2028-01-01', hasta: '2028-12-31' });
  assert.equal(F.moverPeriodo('anio', '2026-12-28', -1), '2026-01-01'); assert.equal(F.moverPeriodo('anio', '2026-05-05', 1), '2027-01-01'); assert.equal(F.moverPeriodo('anio', '2026-12-28', 1), '2028-01-01');
  const regs = [r('2026-12-20', { cantidad: 50 }), r('2026-12-26', { cantidad: 3 }), r('2026-12-31', { cantidad: 4 })];
  const dic = C.totalesGrupo(regs, '2027-01-01'), ene = C.totalesGrupo(regs, '2027-01-02');
  assert.deepEqual([dic.anio, ene.anio, dic.mes, ene.mes, dic.racha, ene.racha], [7, 7, 7, 0, 1, 1]);
  assert.equal(C.totalesGrupo(regs, '2026-12-26').anio, 0);
  assert.equal(evaluar(regs, F.INICIO).get('t10').valor, 7);
});
test('ranking junta mayúsculas y tildes, y respeta la ñ', () => {
  const x = C.ranking([r('2027-01-01', { sitio: 'bar pepe', cantidad: 2 }), r('2027-01-02', { sitio: 'Bar Pepé' }), r('2027-01-02', { sitio: 'Peña' }), r('2027-01-02', { sitio: 'Pena' })], 'sitio');
  assert.equal(x.length, 3); assert.equal(x[0].unidades, 3); assert.equal(x[0].noches, 2);
});
test('límites', () => {
  assert.equal(C.estadoLimite(3, null), null);
  assert.deepEqual([7, 8, 10, 11].map((u) => C.estadoLimite(u, 10).nivel), ['bien', 'cerca', 'tope', 'pasado']);
});
test('precios', () => {
  assert.equal(C.leerPrecio('2,5').valor, 250); assert.equal(C.leerPrecio(' 1.80 €').valor, 180); assert.equal(C.leerPrecio('').valor, null);
  assert.equal(C.leerPrecio('0').valor, 0); assert.equal(C.leerPrecio('abc').ok, false); assert.equal(C.leerPrecio('-2').ok, false);
});
test('recordatorio de copia cada 30 días', () => {
  assert.equal(C.tocaCopia('2027-02-10', null, null), false);
  assert.equal(C.tocaCopia('2027-01-20', null, '2027-01-01'), false);
  assert.equal(C.tocaCopia('2027-01-31', null, '2027-01-01'), true);
  assert.equal(C.tocaCopia('2027-02-01', '2027-01-31', '2027-01-01'), false);
  assert.equal(C.tocaCopia('2027-01-31', null, '2027-01-01', '2027-02-03'), false);
});
test('logros: fecha correcta y 2026 no cuenta en 2027', () => {
  const regs = [r('2026-12-31', { cantidad: 50 }), ...Array.from({ length: 12 }, (_, i) => r(`2027-01-${String(i + 1).padStart(2, '0')}`, { sitio: 'Bar' }))];
  const e = evaluar(regs, '2027-01-01');
  assert.equal(e.get('t10').fecha, '2027-01-10'); assert.equal(e.get('t25').fecha, null); assert.equal(e.get('casa').fecha, '2027-01-10');
});
test('logros: una sola noche no enciende los de noches repetidas; ids únicos', () => {
  const e = evaluar([r('2027-01-01', { cantidad: 20, sitio: 'Bar', gente: ['Ana'] })], '2027-01-01');
  assert.equal(e.get('casa').valor, 1); assert.equal(e.get('uyc').valor, 1);
  assert.equal(new Set(TODOS.map((l) => l.id)).size, TODOS.length);
});
test('copia: ida y vuelta, y rechaza lo dañado', () => {
  const regs = [r('2027-01-01', { precio: 180, sitio: 'Bar', gente: ['Ana'] })];
  const c = leerCopia(JSON.stringify(crearCopia({ registros: regs, bebidas: DE_SERIE, ajustes: { limiteSemana: 10 } })));
  assert.deepEqual(c.registros, regs); assert.deepEqual(c.bebidas, DE_SERIE); assert.equal(c.ajustes.limiteSemana, 10);
  assert.throws(() => leerCopia('hola')); assert.throws(() => leerCopia('{}'));
  assert.throws(() => leerCopia(JSON.stringify(crearCopia({ registros: [r('2027-02-30')], bebidas: DE_SERIE, ajustes: {} }))));
});
test('totales del grupo: sin la noche en curso, y la racha en días seguidos bebiendo', () => {
  const regs = [r('2026-12-31', { cantidad: 9 }), r('2027-02-20', { cantidad: 2, sitio: 'Bar' }), r('2027-03-01', { cantidad: 1 }), r('2027-03-02', { bebida: 'vino', sitio: 'bar' }), r('2027-03-05', { cantidad: 7 })];
  assert.deepEqual(C.totalesGrupo(regs, '2027-03-05'), { hasta: '2027-03-04', mes: 2, anio: 13, sitios: 1, variedad: 2, racha: 2 });
  assert.equal(C.totalesGrupo([], '2027-03-05').racha, 0);
});
test('detalle para el grupo: qué y cuánto del mes y de la temporada, sin sitios, gente ni la noche en curso', () => {
  const regs = [r('2026-12-27', { cantidad: 2, precio: 300, sitio: 'Bar', gente: ['Ana'] }), r('2027-01-02', { bebida: 'vino', precio: null }), r('2027-01-02', { precio: 250 }), r('2027-01-05', { cantidad: 9, precio: 100 })];
  const d = C.detalleGrupo(regs, '2027-01-05', (id) => id.toUpperCase());
  assert.deepEqual(d, { mes: { gasto: 250, sinPrecio: 1, bebidas: [['CANA', 1], ['VINO', 1]] }, anio: { gasto: 850, sinPrecio: 1, bebidas: [['CANA', 3], ['VINO', 1]] } });
  assert.ok(!/Bar|Ana/.test(JSON.stringify(d)));
  const muchas = C.detalleGrupo(Array.from({ length: 15 }, (_, i) => r('2027-01-02', { bebida: `b${i}` })), '2027-01-05', (x) => x).mes.bebidas;
  assert.equal(muchas.length, 12); assert.deepEqual(muchas.at(-1), ['Otras', 4]);
});
test('servidor: la noche en curso no se enseña hasta las 6:00 de Madrid', async () => {
  const { nocheEnCurso: n, visibles } = await import('../servidor/src/noche.js');
  assert.deepEqual(['2026-12-27T04:59:00Z', '2026-12-27T05:00:00Z', '2027-01-01T00:30:00Z', '2027-07-10T03:59:00Z', '2027-07-10T04:00:00Z'].map((x) => n(Date.parse(x))), ['2026-12-26', '2026-12-27', '2026-12-31', '2027-07-09', '2027-07-10']);
  const totales = { hasta: '2026-12-25', anio: 0 }, proximos = { hasta: '2026-12-26', anio: 7 };
  assert.equal(visibles({ totales, proximos }, '2026-12-26'), totales); assert.equal(visibles({ totales, proximos }, '2026-12-27'), proximos);
  assert.equal(visibles({ totales }, '2026-12-27'), totales); assert.equal(visibles({ totales: null }, '2026-12-27'), null);
});
test('clasificar: empates comparten puesto y los datos de otro mes no cuentan', async () => {
  const { clasificar } = await import('../js/grupo.js');
  const m = (apodo, mes, hasta) => ({ id: apodo, apodo, totales: { hasta, mes, anio: mes } });
  const l = clasificar([m('A', 3, '2027-03-04'), m('B', 9, '2027-02-27'), m('C', 3, '2027-03-02'), { id: 'D', apodo: 'D', totales: null }], 'mes', '2027-03-04');
  assert.equal(clasificar([m('A', 7, '2026-12-31')], 'anio', '2027-01-04')[0].valor, 7); // aún no ha abierto la app en enero
  assert.deepEqual(l.map((x) => [x.apodo, x.valor, x.puesto]), [['A', 3, 1], ['C', 3, 1], ['B', 0, 3], ['D', 0, 3]]);
});
test('precios con décimas de céntimo: 20 cigarros son 6,50 €', () => {
  const p = C.leerPrecio('0,325').valor; assert.equal(p, 32.5); assert.equal(C.precioTxt(p), '0,325'); assert.equal(C.precioTxt(300), '3,00');
  assert.equal(C.totales([r('2027-01-01', { cantidad: 20, precio: p })]).centimos, 650);
});
test('una copia antigua recupera las bebidas de serie nuevas', () => {
  const c = leerCopia(JSON.stringify(crearCopia({ registros: [], bebidas: DE_SERIE.slice(0, 6), ajustes: {} })));
  assert.deepEqual(c.bebidas, DE_SERIE); assert.equal(c.bebidas.find((b) => b.id === 'cigarro').aparte, true);
});
