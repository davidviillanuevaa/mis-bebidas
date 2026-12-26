// Los precios van en céntimos (con décimas). «aparte»: suma al gasto pero no cuenta como bebida.
// Guardado en el móvil (IndexedDB). Reglas para no perder nunca un registro:
//  - Las migraciones solo AÑADEN (nunca deleteObjectStore ni deleteDatabase).
//  - El service worker no toca esta base de datos.
//  - Una acción se da por hecha cuando la transacción se ha completado.
import { esFecha, esHora } from './fechas.js';

const NOMBRE = 'penultima';
const VERSION = 4;
let abierta = null;

export const DE_SERIE = [
  { id: 'cana', nombre: 'Caña', icono: 'cana', color: 'ambar', precio: 300 },
  { id: 'tercio', nombre: 'Tercio', icono: 'tercio', color: 'lima', precio: 300 },
  { id: 'vino', nombre: 'Copa de vino', icono: 'vino', color: 'rosa', precio: 300 },
  { id: 'cubata', nombre: 'Cubata', icono: 'cubata', color: 'cian', precio: 700 },
  { id: 'chupito', nombre: 'Chupito', icono: 'chupito', color: 'violeta', precio: 200 },
  { id: 'jager', nombre: 'Jägerbomb', icono: 'bomba', color: 'naranja', precio: 800 },
  { id: 'previa', nombre: 'Copa de previa', icono: 'plastico', color: 'menta', precio: 150 },
  { id: 'cigarro', nombre: 'Cigarro', icono: 'cigarro', color: 'crema', precio: 32, aparte: true }, // cajetilla de 20 a 6,50 €
].map((b, i) => ({ ...b, orden: i, precios: {}, borrada: false }));

// Bebidas de serie que no están (ni borradas), colocadas al final
function faltan(tengo) {
  const ultimo = Math.max(-1, ...tengo.map((b) => b.orden));
  return DE_SERIE.filter((d) => !tengo.some((b) => b.id === d.id)).map((d, i) => ({ ...d, orden: ultimo + 1 + i }));
}

function abrir() {
  if (abierta) return abierta;
  abierta = new Promise((ok, mal) => {
    const pet = indexedDB.open(NOMBRE, VERSION);
    pet.onupgradeneeded = (ev) => {
      const db = pet.result;
      if (ev.oldVersion < 1) {
        db.createObjectStore('registros', { keyPath: 'id' }).createIndex('noche', 'noche');
        const b = db.createObjectStore('bebidas', { keyPath: 'id' });
        DE_SERIE.forEach((x) => b.put(x));
        db.createObjectStore('ajustes', { keyPath: 'clave' });
      }
      if (ev.oldVersion >= 1 && ev.oldVersion < 4) {
        // v2: precios de serie donde no había. v3: previa a 1,50 €. v4: cigarro a 0,32 € y fuera copa discoteca.
        const b = pet.transaction.objectStore('bebidas'), q = b.getAll(), v = ev.oldVersion;
        q.onsuccess = () => {
          for (const x of q.result) {
            const s = DE_SERIE.find((d) => d.id === x.id);
            if (x.id === 'discoteca') b.put({ ...x, borrada: true }); // se quita de la barra; lo apuntado se queda
            else if (s && ((v === 1 && x.precio == null) || (v < 3 && x.id === 'previa' && x.precio === 0) || (x.id === 'cigarro' && x.precio === 32.5))) b.put({ ...x, precio: s.precio });
          }
          faltan(q.result).forEach((x) => b.put(x));
        };
      }
      // Próximas versiones: if (ev.oldVersion < 5) { …solo añadir… }
    };
    pet.onsuccess = () => {
      const db = pet.result;
      db.onclose = () => { abierta = null; }; // iOS puede cerrarla en segundo plano
      db.onversionchange = () => { db.close(); abierta = null; };
      ok(db);
    };
    pet.onerror = () => { abierta = null; mal(pet.error); };
    pet.onblocked = () => { abierta = null; mal(new Error('Cierra otras ventanas de la app y vuelve a abrirla.')); };
  });
  return abierta;
}

async function tx(almacenes, modo, trabajo) {
  for (let intento = 0; ; intento++) {
    let t;
    try {
      const db = await abrir();
      t = db.transaction(almacenes, modo, modo === 'readwrite' ? { durability: 'strict' } : undefined);
    } catch (e) { // conexión muerta tras volver de segundo plano: se reabre una vez
      abierta = null;
      if (intento) throw e;
      continue;
    }
    return new Promise((ok, mal) => {
      let salida;
      t.oncomplete = () => ok(typeof salida === 'function' ? salida() : salida);
      t.onabort = () => mal(t.error || new Error('No se ha podido guardar.'));
      try { salida = trabajo((n) => t.objectStore(n)); } catch (e) { t.abort(); mal(e); }
    });
  }
}

export const cargar = () => tx(['registros', 'bebidas', 'ajustes'], 'readonly', (s) => {
  const r = s('registros').getAll(), b = s('bebidas').getAll(), a = s('ajustes').getAll();
  return () => ({
    registros: r.result,
    bebidas: b.result.sort((x, y) => x.orden - y.orden),
    ajustes: Object.fromEntries(a.result.map((x) => [x.clave, x.valor])),
  });
});

// cambios: { registros:[…], bebidas:[…], ajustes:{…}, borrar:[ids] } en una sola transacción
export const guardar = (c) => tx(['registros', 'bebidas', 'ajustes'], 'readwrite', (s) => {
  (c.borrar || []).forEach((id) => s('registros').delete(id));
  (c.registros || []).forEach((x) => s('registros').put(x));
  (c.bebidas || []).forEach((x) => s('bebidas').put(x));
  Object.entries(c.ajustes || {}).forEach(([clave, valor]) => s('ajustes').put({ clave, valor }));
});

// ---------- copia de seguridad ----------
export const FORMATO = 'la-penultima';
export const crearCopia = ({ registros, bebidas, ajustes }) => ({
  formato: FORMATO, version: 1, creada: new Date().toISOString(),
  registros, bebidas,
  ajustes: { limiteSemana: ajustes.limiteSemana ?? null, limiteMes: ajustes.limiteMes ?? null },
});

const texto = (v, max = 60) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const centimos = (v) => (Number.isFinite(v) && v >= 0 && v <= 999999 ? Math.round(v * 10) / 10 : null);
const limite = (v) => (Number.isInteger(v) && v > 0 && v <= 9999 ? v : null);

export function leerCopia(txt) {
  let c;
  try { c = JSON.parse(txt); } catch { throw new Error('Ese archivo no es una copia de La Penúltima.'); }
  if (c?.formato !== FORMATO || !Array.isArray(c.registros) || !Array.isArray(c.bebidas)) throw new Error('Ese archivo no es una copia de La Penúltima.');
  if (c.version > 1) throw new Error('La copia es de una versión más nueva. Actualiza la app y prueba otra vez.');
  const bebidas = c.bebidas.map((b, i) => {
    if (!texto(b?.id) || !texto(b?.nombre)) throw new Error('La copia está dañada: hay una bebida sin nombre.');
    const precios = {};
    for (const [k, v] of Object.entries(b.precios || {})) if (centimos(v) != null) precios[k] = v;
    return { id: texto(b.id), nombre: texto(b.nombre, 24), icono: texto(b.icono), color: texto(b.color), orden: Number.isFinite(b.orden) ? b.orden : i, precio: centimos(b.precio), precios, borrada: !!b.borrada, ...(b.aparte === true ? { aparte: true } : {}) };
  });
  bebidas.push(...faltan(bebidas)); // copias de antes de que existieran
  const ids = new Set(bebidas.map((b) => b.id));
  const registros = c.registros.map((r, i) => {
    if (!texto(r?.id) || !ids.has(r.bebida) || !esFecha(r.noche) || !esHora(r.hora) || !(Number.isInteger(r.cantidad) && r.cantidad > 0 && r.cantidad <= 99)) {
      throw new Error(`La copia está dañada (registro ${i + 1}). No se ha cambiado nada.`);
    }
    return {
      id: texto(r.id), bebida: r.bebida, noche: r.noche, hora: r.hora, cantidad: r.cantidad, precio: centimos(r.precio),
      sitio: texto(r.sitio), gente: (Array.isArray(r.gente) ? r.gente : []).map((g) => texto(g)).filter(Boolean),
      creado: Number(r.creado) || 0, tocado: Number(r.tocado) || 0,
    };
  });
  return { registros, bebidas, ajustes: { limiteSemana: limite(c.ajustes?.limiteSemana), limiteMes: limite(c.ajustes?.limiteMes) } };
}

export const importar = (copia, modo, actual) => {
  if (modo === 'sustituir') {
    return tx(['registros', 'bebidas', 'ajustes'], 'readwrite', (s) => {
      s('registros').clear(); s('bebidas').clear();
      copia.registros.forEach((x) => s('registros').put(x));
      copia.bebidas.forEach((x) => s('bebidas').put(x));
      Object.entries(copia.ajustes).forEach(([clave, valor]) => s('ajustes').put({ clave, valor }));
    });
  }
  // Juntar: no duplica; si un registro está en los dos lados, gana el retocado más tarde.
  const mios = new Map(actual.registros.map((r) => [r.id, r]));
  const misBebidas = new Set(actual.bebidas.map((b) => b.id));
  return guardar({
    registros: copia.registros.filter((r) => !mios.has(r.id) || r.tocado > (mios.get(r.id).tocado || 0)),
    bebidas: copia.bebidas.filter((b) => !misBebidas.has(b.id)),
  });
};
