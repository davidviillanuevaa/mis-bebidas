// Una noche acaba a las 6:00 de Madrid del día siguiente. Hasta entonces sus bebidas no salen en el ranking.
const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
export function nocheEnCurso(ahora) {
  const p = Object.fromEntries(dia.formatToParts(ahora).map((x) => [x.type, x.value])), d = new Date(`${p.year}-${p.month}-${p.day}T12:00Z`);
  if (+p.hour < 6) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
// totales: noches acabadas cuando se enviaron. proximos: lo mismo contando la noche de entonces.
export const visibles = ({ totales, proximos }, noche) => (proximos && proximos.hasta < noche && proximos.hasta > (totales?.hasta || '') ? proximos : totales || null);
