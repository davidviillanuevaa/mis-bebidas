// Servidor de los grupos. Guarda SOLO: nombre del grupo, apodos, totales
// (con qué bebe y cuánto gasta quien elige enseñarlo) y la dirección de notificaciones.
// Lo que alguien acaba de apuntar pasa por aquí para avisar y se borra al enviarlo.
import { DurableObject } from 'cloudflare:workers';
import { crearClaves, enviar, endpointValido, b64 } from './push.js';
import { nocheEnCurso, visibles } from './noche.js';

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin letras que se confundan
const MAX_MIEMBROS = 30, MAX_PENDIENTES = 20, MAX_CUERPO = 4096;
const ESPERA = 10_000; // margen para "Deshacer" antes de avisar

class Fallo extends Error { constructor(estado, msg) { super(msg); this.estado = estado; } }
const texto = (v, max, que) => {
  const t = limpio(v).replace(/\s+/g, ' ');
  if (!t || t.length > max) throw new Fallo(400, `${que}: escribe entre 1 y ${max} caracteres.`);
  return t;
};
const azar = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
const huella = async (s) => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const nuevoCodigo = () => {
  let c = '';
  while (c.length < 10) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && c.length < 10) c += ALFABETO[b % 31];
  return c;
};
const num = (v) => (Number.isInteger(v) && v >= 0 && v <= 99999 ? v : 0);
const limpio = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202f\u2066-\u2069]/g, '').trim() : '');
const leerDetalle = (d) => ({
  gasto: Number.isInteger(d?.gasto) && d.gasto >= 0 && d.gasto <= 99_999_999 ? d.gasto : 0, sinPrecio: num(d?.sinPrecio),
  bebidas: (Array.isArray(d?.bebidas) ? d.bebidas : []).slice(0, 12).map((x) => [limpio(x?.[0]).slice(0, 24) || '¿?', num(x?.[1])]),
});
const leerTotales = (t) => {
  if (!t || !/^\d{4}-\d\d-\d\d$/.test(t.hasta)) throw new Fallo(400, 'Totales no válidos.');
  return { hasta: t.hasta, mes: num(t.mes), anio: num(t.anio), sitios: num(t.sitios), variedad: num(t.variedad), racha: num(t.racha), ...(t.detalle && typeof t.detalle === 'object' ? { detalle: { mes: leerDetalle(t.detalle.mes), anio: leerDetalle(t.detalle.anio) } } : {}) };
};

export default {
  async fetch(pet, env) {
    const origen = env.ORIGEN;
    const cab = { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const json = (d, status = 200) => Response.json(d, { status, headers: cab });
    if (pet.method === 'OPTIONS') return new Response(null, { status: 204, headers: cab });
    const ruta = new URL(pet.url).pathname.split('/').filter(Boolean);
    if (!ruta.length) return json({ app: 'La Penúltima', ok: true });
    try {
      if (pet.headers.get('origin') !== origen) throw new Fallo(403, 'Origen no permitido.');
      if (ruta[0] !== 'grupos') throw new Fallo(404, 'No existe.');
      let cuerpo = {};
      if (pet.method === 'POST' || pet.method === 'PUT') {
        const t = await pet.text();
        if (t.length > MAX_CUERPO) throw new Fallo(413, 'Demasiado grande.');
        try { cuerpo = JSON.parse(t); } catch { throw new Fallo(400, 'Petición no válida.'); }
        if (!cuerpo || typeof cuerpo !== 'object') throw new Fallo(400, 'Petición no válida.');
      }
      let codigo = ruta[1], accion = ruta.slice(2);
      if (!codigo) { if (pet.method !== 'POST') throw new Fallo(404, 'No existe.'); codigo = nuevoCodigo(); accion = ['crear']; }
      else if (!/^[A-Z2-9]{10}$/.test(codigo) || accion[0] === 'crear') throw new Fallo(404, 'Ese código no existe. Revísalo.');
      const r = await env.GRUPO.get(env.GRUPO.idFromName(codigo)).atender({ metodo: pet.method, accion, cuerpo, codigo, auth: pet.headers.get('authorization') || '' });
      return json(r.datos, r.estado);
    } catch (e) {
      if (e instanceof Fallo) return json({ error: e.message }, e.estado);
      console.error(e);
      return json({ error: 'El servidor ha fallado. Prueba otra vez.' }, 500);
    }
  },
};

export class Grupo extends DurableObject {
  async atender(p) {
    try { return { estado: 200, datos: await this.hacer(p) }; } catch (e) {
      if (e instanceof Fallo) return { estado: e.estado, datos: { error: e.message } };
      throw e;
    }
  }
  async miembros() { return [...(await this.ctx.storage.list({ prefix: 'm:' })).values()].sort((a, b) => a.alta - b.alta); }

  async hacer({ metodo, accion, cuerpo, codigo, auth }) {
    const s = this.ctx.storage, que = `${metodo} ${accion[0] || ''}`;
    if (que === 'POST crear') {
      if (await s.get('grupo')) throw new Fallo(409, 'Prueba otra vez.');
      const nombre = texto(cuerpo.nombre, 24, 'Nombre del grupo'), apodo = texto(cuerpo.apodo, 16, 'Apodo');
      const claves = await crearClaves();
      await s.put({ grupo: { nombre, codigo }, claves });
      return { codigo, ...(await this.alta(apodo)) };
    }
    const grupo = await s.get('grupo');
    if (!grupo) throw new Fallo(404, 'Ese código no existe. Revísalo.');
    if (que === 'POST entrar') {
      const apodo = texto(cuerpo.apodo, 16, 'Apodo'), todos = await this.miembros();
      if (todos.length >= MAX_MIEMBROS) throw new Fallo(409, 'El grupo está lleno.');
      if (todos.some((m) => m.apodo.toLocaleLowerCase('es') === apodo.toLocaleLowerCase('es'))) throw new Fallo(409, 'Ya hay alguien con ese apodo en el grupo.');
      return { codigo, ...(await this.alta(apodo)) };
    }

    const [id, clave] = auth.replace(/^Bearer /, '').split('.');
    const yo = id && clave && /^[\w-]{8,24}$/.test(id) ? await s.get(`m:${id}`) : null;
    if (!yo || yo.huella !== await huella(clave)) throw new Fallo(401, 'Ya no estás en este grupo.');
    const mio = `m:${id}`;

    if (que === 'GET ') {
      const todos = await this.miembros(), noche = this.env.NOCHE_PRUEBAS || nocheEnCurso(Date.now());
      return { nombre: grupo.nombre, creo: todos[0].id === id, miembros: todos.map((m) => ({ id: m.id, apodo: m.apodo, totales: visibles(m, noche) })) };
    }
    if (que === 'PUT yo') {
      if (cuerpo.totales) { yo.totales = leerTotales(cuerpo.totales); yo.proximos = cuerpo.proximos ? leerTotales(cuerpo.proximos) : null; }
      if ('recibe' in cuerpo) yo.recibe = ['todas', 'primera', 'no'].includes(cuerpo.recibe) ? cuerpo.recibe : 'no';
      if ('suscripcion' in cuerpo) {
        const x = cuerpo.suscripcion;
        if (x === null) yo.suscripcion = null;
        else {
          if (!endpointValido(x?.endpoint, this.env.PUSH_PRUEBAS) || !/^[\w-]{87}$/.test(x.p256dh) || !/^[\w-]{22}$/.test(x.auth)) throw new Fallo(400, 'Este navegador no sirve para notificaciones.');
          yo.suscripcion = { endpoint: x.endpoint, p256dh: x.p256dh, auth: x.auth };
        }
      }
      await s.put(mio, yo);
      return { ok: true };
    }
    if (que === 'POST avisos') {
      const aviso = texto(cuerpo.id, 40, 'Aviso'), bebida = texto(cuerpo.bebida, 24, 'Bebida');
      if (!/^\d{4}-\d\d-\d\d$/.test(cuerpo.noche)) throw new Fallo(400, 'Aviso no válido.');
      if ((await s.list({ prefix: 'a:', limit: MAX_PENDIENTES })).size >= MAX_PENDIENTES) throw new Fallo(429, 'Demasiados avisos.');
      const envio = Date.now() + (this.env.ESPERA_PRUEBAS ? +this.env.ESPERA_PRUEBAS : ESPERA);
      await s.put(`a:${id}:${aviso}`, { de: id, bebida, noche: cuerpo.noche, envio });
      if (!(await s.getAlarm())) await s.setAlarm(envio);
      return { ok: true };
    }
    if (que === 'DELETE avisos') { await s.delete(`a:${id}:${accion[1]}`); return { ok: true }; }
    if (que === 'DELETE yo') return this.baja(id);
    if (que === 'DELETE miembros') {
      if ((await this.miembros())[0].id !== id) throw new Fallo(403, 'Solo puede quitar a alguien quien lleva más tiempo en el grupo.');
      return this.baja(accion[1]);
    }
    throw new Fallo(404, 'No existe.');
  }

  async alta(apodo) {
    const s = this.ctx.storage, id = azar(9), clave = azar(24);
    await s.put(`m:${id}`, { id, apodo, huella: await huella(clave), alta: Date.now(), totales: null, suscripcion: null, recibe: 'no' });
    return { id, clave, nombre: (await s.get('grupo')).nombre, publica: (await s.get('claves')).publica };
  }
  async baja(id) {
    const s = this.ctx.storage;
    await s.delete(`m:${id}`);
    for (const k of (await s.list({ prefix: `a:${id}:` })).keys()) await s.delete(k);
    if (!(await this.miembros()).length) { await s.deleteAlarm(); await s.deleteAll(); } // grupo vacío: no queda nada
    return { ok: true };
  }

  async alarm() {
    const s = this.ctx.storage, ahora = Date.now(), claves = await s.get('claves');
    const cola = [...(await s.list({ prefix: 'a:' }))].sort((a, b) => a[1].envio - b[1].envio), todos = await this.miembros();
    for (const [k, a] of cola) {
      if (a.envio > ahora) continue;
      await s.delete(k); // antes de enviar: si algo falla, mejor un aviso menos que uno repetido
      const de = await s.get(`m:${a.de}`); // recién leído: puede haber cambiado durante un envío
      if (!de) continue;
      const primera = de.ultimaNoche !== a.noche;
      if (primera) { de.ultimaNoche = a.noche; await s.put(`m:${de.id}`, de); }
      await Promise.all(todos.filter((m) => m.id !== de.id && m.suscripcion && (m.recibe === 'todas' || (m.recibe === 'primera' && primera))).map(async (m) => {
        try {
          const st = await enviar(m.suscripcion, { titulo: de.apodo, texto: primera ? `Abre la noche con: ${a.bebida}` : `Se ha pedido: ${a.bebida}`, etiqueta: de.id }, claves, this.env.ORIGEN);
          if (st === 404 || st === 410) { // ese móvil ya no recibe: se olvida su dirección
            const act = await s.get(`m:${m.id}`);
            if (act?.suscripcion?.endpoint === m.suscripcion.endpoint) await s.put(`m:${m.id}`, { ...act, suscripcion: null });
          } else if (st >= 400) console.error('push', st);
        } catch (e) { console.error('push', e.message); }
      }));
    }
    const quedan = [...(await s.list({ prefix: 'a:' })).values()].map((a) => a.envio);
    if (quedan.length) await s.setAlarm(Math.min(...quedan));
  }
}
