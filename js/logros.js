import { ordenar } from './calculos.js';

// Premian beber más a lo largo del año, probar más cosas y salir a más sitios.
// A propósito, ninguno depende de cuánto se bebe en una sola noche ni de la prisa.
const suma = (r) => r.reduce((s, x) => s + x.cantidad, 0);
const de = (id) => (r) => suma(r.filter((x) => x.bebida === id));
const distintos = (f) => (r) => new Set(r.flatMap(f)).size;
const maxPor = (f, peso = () => 1) => (r) => {
  const m = new Map(), v = new Set();
  let max = 0;
  for (const x of r) for (const k of [f(x)].flat().filter(Boolean)) {
    const u = `${k}|${x.noche}`;
    if (peso === 'noches') { if (v.has(u)) continue; v.add(u); }
    const n = (m.get(k) || 0) + (peso === 'noches' ? 1 : x.cantidad);
    m.set(k, n); if (n > max) max = n;
  }
  return max;
};
const k = (s) => s.toLowerCase();

export const LOGROS = [
  { grupo: 'La cuenta del año', lista: [
    { id: 't1', nombre: 'Se abre la barra', texto: 'Tu primera bebida', meta: 1, valor: suma },
    { id: 't10', nombre: 'Ya te saludan', texto: '10 bebidas', meta: 10, valor: suma },
    { id: 't25', nombre: 'Parroquiano', texto: '25 bebidas', meta: 25, valor: suma },
    { id: 't50', nombre: 'Taburete fijo', texto: '50 bebidas', meta: 50, valor: suma },
    { id: 't100', nombre: 'Placa en la barra', texto: '100 bebidas', meta: 100, valor: suma },
    { id: 't200', nombre: 'Socio capitalista', texto: '200 bebidas', meta: 200, valor: suma },
    { id: 't365', nombre: 'Una por cada día', texto: '365 bebidas en total', meta: 365, valor: suma },
    { id: 't500', nombre: 'El bar lleva tu nombre', texto: '500 bebidas', meta: 500, valor: suma },
  ] },
  { grupo: 'Especialista', lista: [
    { id: 'cana', nombre: 'Bien tirada', texto: '50 cañas', meta: 50, valor: de('cana') },
    { id: 'tercio', nombre: 'Abridor de oro', texto: '50 tercios', meta: 50, valor: de('tercio') },
    { id: 'vino', nombre: 'Sumiller de barrio', texto: '30 copas de vino', meta: 30, valor: de('vino') },
    { id: 'cubata', nombre: 'Hielos hasta arriba', texto: '30 cubatas', meta: 30, valor: de('cubata') },
    { id: 'chupito', nombre: 'Invita la casa', texto: '25 chupitos', meta: 25, valor: de('chupito') },
    { id: 'jager', nombre: 'Efecto dominó', texto: '20 Jägerbombs', meta: 20, valor: de('jager') },
    { id: 'siempre', nombre: 'Lo de siempre', texto: '100 veces la misma bebida', meta: 100, valor: maxPor((x) => x.bebida) },
  ] },
  { grupo: 'De ruta', lista: [
    { id: 'carta', nombre: 'La carta entera', texto: '6 bebidas distintas', meta: 6, valor: distintos((x) => [x.bebida]) },
    { id: 'ruta', nombre: 'Ruta de bares', texto: '10 sitios distintos', meta: 10, valor: distintos((x) => (x.sitio ? [k(x.sitio)] : [])) },
    { id: 'mapa', nombre: 'Te sabes el callejero', texto: '25 sitios distintos', meta: 25, valor: distintos((x) => (x.sitio ? [k(x.sitio)] : [])) },
    { id: 'casa', nombre: 'Como en casa', texto: '10 noches en el mismo sitio', meta: 10, valor: maxPor((x) => x.sitio && k(x.sitio), 'noches') },
    { id: 'panda', nombre: 'Mesa grande', texto: '8 acompañantes distintos', meta: 8, valor: distintos((x) => x.gente.map(k)) },
    { id: 'uyc', nombre: 'Uña y carne', texto: '15 noches con la misma persona', meta: 15, valor: maxPor((x) => x.gente.map(k), 'noches') },
    { id: 'meses', nombre: 'Doce campanadas', texto: 'Brindar en los 12 meses', meta: 12, valor: distintos((x) => [x.noche.slice(5, 7)]) },
  ] },
];
export const TODOS = LOGROS.flatMap((g) => g.lista);

export function evaluar(regs, inicio) {
  const r = ordenar(regs.filter((x) => x.noche >= inicio));
  const res = new Map();
  for (const l of TODOS) {
    const valor = l.valor(r);
    let fecha = null;
    if (valor >= l.meta) { // el valor nunca baja al añadir registros: búsqueda binaria de la fecha
      let a = 1, b = r.length;
      while (a < b) { const m = (a + b) >> 1; if (l.valor(r.slice(0, m)) >= l.meta) b = m; else a = m + 1; }
      fecha = r[a - 1].noche;
    }
    res.set(l.id, { valor, fecha });
  }
  return res;
}
