// Lo único que sale del móvil, y solo si entras en un grupo: apodo, totales y, si lo dejas activo,
// qué acabas de apuntar y qué bebes y gastas en total.
import { SERVIDOR } from './config.js';
import { temporada } from './fechas.js';

export class ErrorGrupo extends Error { constructor(msg, estado) { super(msg); this.estado = estado; } }

export async function api(metodo, ruta, cuerpo, g) {
  let r, d;
  try {
    r = await fetch(`${SERVIDOR}/grupos${ruta}`, {
      method: metodo, keepalive: true, cache: 'no-store', signal: AbortSignal.timeout(12000),
      headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(g ? { Authorization: `Bearer ${g.id}.${g.clave}` } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
  } catch { throw new ErrorGrupo('No hay conexión con el grupo. Prueba en un rato.', 0); }
  try { d = await r.json(); } catch { throw new ErrorGrupo('El servidor del grupo no responde bien. Prueba en un rato.', 0); }
  if (!r.ok) throw new ErrorGrupo(d.error || 'El grupo ha dado un error.', r.status);
  return d;
}
export const limpiarCodigo = (t) => String(t).toUpperCase().replace(/[^A-Z0-9]/g, '');
export const verCodigo = (c) => `${c.slice(0, 5)}-${c.slice(5)}`;

export const puedeAvisos = () => 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
export const permiso = () => (puedeAvisos() ? Notification.permission : 'denied');

const aB64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function suscribir(publica) {
  const reg = await navigator.serviceWorker.ready;
  let s = await reg.pushManager.getSubscription();
  if (s && s.options?.applicationServerKey && aB64(s.options.applicationServerKey) !== publica) { await s.unsubscribe(); s = null; }
  s ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64(publica) });
  return { endpoint: s.endpoint, p256dh: aB64(s.getKey('p256dh')), auth: aB64(s.getKey('auth')) };
}
export async function desuscribir() {
  if (!puedeAvisos()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  await (await reg?.pushManager.getSubscription())?.unsubscribe();
}

export const CLASES = [
  { id: 'mes', nombre: 'Mes', uno: 'bebida', varios: 'bebidas' },
  { id: 'anio', nombre: 'Año', uno: 'bebida', varios: 'bebidas' },
  { id: 'sitios', nombre: 'Sitios', uno: 'sitio', varios: 'sitios' },
  { id: 'variedad', nombre: 'Variedad', uno: 'distinta', varios: 'distintas' },
  { id: 'racha', nombre: 'Racha', uno: 'día', varios: 'días' },
];
// ayer = última noche cerrada. Quien no ha abierto la app este mes o este año sale con 0.
export function clasificar(miembros, clase, ayer) {
  const tramo = (f) => (clase === 'mes' ? f.slice(0, 7) : temporada(f));
  const l = miembros.map((m) => {
    const t = m.totales, vale = t && tramo(t.hasta) === tramo(ayer);
    return { id: m.id, apodo: m.apodo, valor: vale ? t[clase] : 0, detalle: vale ? t.detalle?.[clase] || null : null, comparte: !!t?.detalle, hasta: t?.hasta || null, atrasado: !t || t.hasta < ayer };
  }).sort((a, b) => b.valor - a.valor || a.apodo.localeCompare(b.apodo, 'es'));
  l.forEach((x, i) => { x.puesto = i && l[i - 1].valor === x.valor ? l[i - 1].puesto : i + 1; });
  return l;
}
