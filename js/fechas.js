// Todas las fechas son texto local ("2027-01-31") y se calculan en UTC,
// así ni los cambios de hora ni los viajes mueven un registro de noche.
export const CORTE = 6; // lo que se bebe antes de las 6:00 es de la noche anterior
// Desde esta noche cuenta todo (logros, rachas, ranking). La temporada 2027 empieza aquí y no se corta el 1 de enero.
export const INICIO = '2026-12-26';
export const temporada = (f) => (f >= INICIO && f < '2027-01-01' ? '2027' : f.slice(0, 4));
export const inicioTemporada = (f) => (temporada(f) === '2027' ? INICIO : `${temporada(f)}-01-01`);

const p2 = (n) => String(n).padStart(2, '0');
const aUTC = (f) => { const [a, m, d] = f.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)); };
const deUTC = (d) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;

export const esFecha = (f) => typeof f === 'string' && /^\d{4}-\d\d-\d\d$/.test(f) && !isNaN(aUTC(f)) && deUTC(aUTC(f)) === f;
export const esHora = (h) => typeof h === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(h);

export function sumarDias(f, n) { const d = aUTC(f); d.setUTCDate(d.getUTCDate() + n); return deUTC(d); }
export function diasEntre(a, b) { return Math.round((aUTC(b) - aUTC(a)) / 864e5); }

export function ahora(d = new Date()) {
  const fecha = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const hora = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  return { fecha, hora, noche: nocheDe(fecha, hora) };
}
export const nocheDe = (fecha, hora) => (+hora.slice(0, 2) < CORTE ? sumarDias(fecha, -1) : fecha);
export const fechaReal = (noche, hora) => (+hora.slice(0, 2) < CORTE ? sumarDias(noche, 1) : noche);
// Clave ordenable: noche + hora real. Las 01:30 van después de las 23:00.
export const momento = (e) => `${fechaReal(e.noche, e.hora)}T${e.hora}`;

export function lunesDe(f) { const d = aUTC(f).getUTCDay(); return sumarDias(f, -((d + 6) % 7)); }
export function finDeMes(f) { const [a, m] = f.split('-').map(Number); return deUTC(new Date(Date.UTC(a, m, 0))); }
export function sumarMeses(f, n) { const [a, m] = f.split('-').map(Number); return deUTC(new Date(Date.UTC(a, m - 1 + n, 1))); }

export function periodo(tipo, f) {
  if (tipo === 'semana') { const desde = lunesDe(f); return { desde, hasta: sumarDias(desde, 6) }; }
  if (tipo === 'mes') return { desde: `${f.slice(0, 7)}-01`, hasta: finDeMes(f) };
  return { desde: inicioTemporada(f), hasta: temporada(f) === '2026' ? sumarDias(INICIO, -1) : `${temporada(f)}-12-31` };
}
export function moverPeriodo(tipo, f, n) {
  if (tipo === 'semana') return sumarDias(lunesDe(f), 7 * n);
  if (tipo === 'mes') return sumarMeses(f, n);
  return `${+temporada(f) + n}-01-01`;
}

const fmt = (o) => { const x = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', ...o }); return (f) => x.format(aUTC(f)); };
export const largo = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const corto = fmt({ day: 'numeric', month: 'short' });
export const cortoAnio = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
export const mesAnio = fmt({ month: 'long', year: 'numeric' });
export const mesCorto = fmt({ month: 'short' });
export const diaMes = (f) => +f.slice(8);
export function tituloPeriodo(tipo, f) {
  const { desde, hasta } = periodo(tipo, f);
  if (tipo === 'semana') return `${corto(desde)} – ${corto(hasta)}`;
  return tipo === 'mes' ? mesAnio(desde) : temporada(f);
}
