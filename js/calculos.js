import { INICIO, inicioTemporada, sumarDias, diasEntre, momento } from './fechas.js';

// Clave para comparar nombres: "bar pepe" y "Bar Pepe" son el mismo sitio. La ñ se respeta.
export const clave = (s) => String(s).normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');

export const ordenar = (regs) => [...regs].sort((a, b) => {
  const x = momento(a), y = momento(b);
  return x < y ? -1 : x > y ? 1 : (a.creado || 0) - (b.creado || 0);
});

export function porNoche(regs) {
  const m = new Map();
  for (const r of regs) m.set(r.noche, (m.get(r.noche) || 0) + r.cantidad);
  return m;
}
export const entre = (regs, desde, hasta) => regs.filter((r) => r.noche >= desde && r.noche <= hasta);

export function totales(regs) {
  let unidades = 0, centimos = 0, sinPrecio = 0;
  for (const r of regs) {
    unidades += r.cantidad;
    if (r.precio == null) sinPrecio += r.cantidad; else centimos += r.precio * r.cantidad;
  }
  return { unidades, centimos, sinPrecio };
}

// campo: 'bebida' | 'sitio' | 'gente'
export function ranking(regs, campo) {
  const m = new Map();
  for (const r of ordenar(regs)) {
    const valores = campo === 'gente' ? r.gente : r[campo] ? [r[campo]] : [];
    for (const v of valores) {
      const k = campo === 'bebida' ? v : clave(v);
      const o = m.get(k) || { clave: k, nombre: v, unidades: 0, noches: new Set() };
      o.unidades += r.cantidad; o.noches.add(r.noche); o.nombre = v;
      m.set(k, o);
    }
  }
  return [...m.values()].map((o) => ({ ...o, noches: o.noches.size }))
    .sort((a, b) => b.unidades - a.unidades || b.noches - a.noches || String(a.nombre).localeCompare(b.nombre, 'es'));
}

// Racha: noches seguidas con algo apuntado. La noche en curso suma en cuanto apuntas, y no corta la racha hasta que acaba (6:00).
export function rachas(regs, inicio, hoy, desde = inicio, hasta = hoy) {
  const n = porNoche(regs);
  let secos = 0, cerrados = 0, actual = 0, larga = 0;
  for (let f = inicio; f < hoy; f = sumarDias(f, 1)) {
    const seco = !n.get(f);
    actual = seco ? 0 : actual + 1;
    if (actual > larga) larga = actual;
    if (f >= desde && f <= hasta) { cerrados++; if (seco) secos++; }
  }
  if (n.get(hoy)) { actual++; if (actual > larga) larga = actual; }
  return { secos, cerrados, actual, larga };
}

// Totales que ve el grupo: solo noches cerradas, nunca lo que llevas esta noche.
export function totalesGrupo(regs, hoy) {
  const hasta = sumarDias(hoy, -1), desde = hasta < INICIO ? INICIO : inicioTemporada(hasta);
  const r = entre(regs, desde, hasta);
  return {
    hasta, mes: totales(r.filter((x) => x.noche.slice(0, 7) === hasta.slice(0, 7))).unidades, anio: totales(r).unidades,
    sitios: new Set(r.filter((x) => x.sitio).map((x) => clave(x.sitio))).size, variedad: new Set(r.map((x) => x.bebida)).size,
    racha: rachas(r, desde, hoy).larga,
  };
}

// Qué y cuánto, para quien elige enseñarlo al grupo: solo nombres, cantidades y gasto. Ni sitios, ni gente, ni horas.
const MAX_DETALLE = 12;
export function detalleGrupo(regs, hoy, nombre) {
  const hasta = sumarDias(hoy, -1), r = entre(regs, hasta < INICIO ? INICIO : inicioTemporada(hasta), hasta);
  const resumir = (l) => {
    const t = totales(l), b = ranking(l, 'bebida').map((x) => [nombre(x.clave), x.unidades]);
    const resto = b.length > MAX_DETALLE ? b.splice(MAX_DETALLE - 1).reduce((s, x) => s + x[1], 0) : 0;
    return { gasto: Math.round(t.centimos), sinPrecio: t.sinPrecio, bebidas: resto ? [...b, ['Otras', resto]] : b };
  };
  return { mes: resumir(r.filter((x) => x.noche.slice(0, 7) === hasta.slice(0, 7))), anio: resumir(r) };
}

export function estadoLimite(usado, limite) {
  if (!limite) return null;
  const nivel = usado > limite ? 'pasado' : usado >= limite ? 'tope' : usado >= limite * 0.75 ? 'cerca' : 'bien';
  return { usado, limite, nivel, pct: Math.min(100, (usado / limite) * 100) };
}

export const nivelDia = (n) => (n <= 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 7 ? 3 : 4);
export const NIVELES = ['0', '1–2', '3–4', '5–7', '8+'];

export function recientes(regs, campo, max = 8) {
  const vistos = new Map();
  for (const r of ordenar(regs).reverse()) {
    for (const v of campo === 'gente' ? r.gente : r[campo] ? [r[campo]] : []) {
      const k = clave(v);
      if (!vistos.has(k)) vistos.set(k, v);
    }
    if (vistos.size >= max) break;
  }
  return [...vistos.values()].slice(0, max);
}
// Reutiliza la forma ya escrita antes ("bar pepe" -> "Bar Pepe")
export function canonico(texto, regs, campo) {
  const t = String(texto).trim().replace(/\s+/g, ' ');
  if (!t) return '';
  const k = clave(t);
  return recientes(regs, campo, Infinity).find((v) => clave(v) === k) || t;
}

export const tocaCopia = (hoy, ultima, primera, pospuesta) =>
  !!primera && diasEntre(ultima || primera, hoy) >= 30 && !(pospuesta && hoy < pospuesta);

export function leerPrecio(txt) {
  const t = String(txt ?? '').trim().replace(/\s|€/g, '').replace(',', '.');
  if (t === '') return { ok: true, valor: null };
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(t)) return { ok: false };
  return { ok: true, valor: Math.round(parseFloat(t) * 1000) / 10 }; // céntimos, con décimas: un cigarro son 32,5
}
export const euros = (c) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(c / 100);
// Precio de una unidad: enseña la décima de céntimo si la hay (0,325 €)
export const eurosUd = (c) => (c === 0 ? '0 €' : Number.isInteger(c) ? euros(c) : `${precioTxt(c)} €`);
export const precioTxt = (c) => (c == null ? '' : (c / 100).toFixed(Number.isInteger(c) ? 2 : 3).replace('.', ','));
