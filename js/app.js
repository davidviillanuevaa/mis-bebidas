import * as F from './fechas.js';
import * as C from './calculos.js';
import * as D from './datos.js';
import { LOGROS, TODOS, evaluar } from './logros.js';
import { icono, colorDe, ICONOS_BEBIDA, NOMBRE_ICONO, COLORES } from './iconos.js';

import { SERVIDOR } from './config.js';
import * as G from './grupo.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const bebidasTxt = (n) => plural(n, 'bebida', 'bebidas');
const uuid = () => crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const S = {
  registros: [], bebidas: [], ajustes: {}, hoy: F.ahora().noche,
  pestana: 'barra', mes: null, tipo: 'semana', fecha: null, orden: 'bebida', clase: 'mes',
  hojas: [], protegido: null, version: '', swNuevo: null,
};

// ---------- consultas ----------
const bebida = (id) => S.bebidas.find((b) => b.id === id) || { id, nombre: '¿?', icono: 'cubata', color: 'ambar', precios: {} };
// Lo que cuenta como beber: fuera los cigarros, que solo suman al gasto.
const aparte = (r) => !!bebida(r.bebida).aparte;
const bebido = (regs) => regs.filter((r) => !aparte(r));
const cigarros = (regs) => regs.filter(aparte).reduce((s, r) => s + r.cantidad, 0);
const cuentaTxt = (regs) => {
  const n = C.totales(bebido(regs)).unidades, c = cigarros(regs);
  return [n || !c ? bebidasTxt(n) : '', c ? plural(c, 'cigarro', 'cigarros') : ''].filter(Boolean).join(' y ');
};
const activas = () => S.bebidas.filter((b) => !b.borrada).sort((a, b) => a.orden - b.orden);
const deNoche = (n) => C.ordenar(S.registros.filter((r) => r.noche === n));
const inicio = () => F.INICIO;
const precioDe = (b, sitio) => b.precios?.[C.clave(sitio || '')] ?? b.precio ?? null;
function contexto(noche) {
  const c = S.ajustes.contexto;
  if (c && c.noche === noche) return { sitio: c.sitio, gente: c.gente };
  const ult = S.registros.filter((r) => r.noche === noche).sort((a, b) => (b.tocado || 0) - (a.tocado || 0))[0];
  return ult ? { sitio: ult.sitio, gente: ult.gente } : { sitio: '', gente: [] };
}
const limiteDe = (tipo, f = S.hoy) => {
  const { desde, hasta } = F.periodo(tipo, f);
  return C.estadoLimite(C.totales(bebido(C.entre(S.registros, desde, hasta))).unidades, tipo === 'semana' ? S.ajustes.limiteSemana : S.ajustes.limiteMes);
};
const pruebas = () => S.registros.filter((r) => r.noche < F.INICIO);

// ---------- guardar ----------
async function guardar(cambios) {
  try { await D.guardar(cambios); } catch (e) {
    console.error(e);
    avisar('No se ha podido guardar. Prueba otra vez.', { error: true });
    return false;
  }
  if (cambios.borrar) { const q = new Set(cambios.borrar); S.registros = S.registros.filter((r) => !q.has(r.id)); }
  for (const r of cambios.registros || []) { const i = S.registros.findIndex((x) => x.id === r.id); if (i < 0) S.registros.push(r); else S.registros[i] = r; }
  for (const b of cambios.bebidas || []) { const i = S.bebidas.findIndex((x) => x.id === b.id); if (i < 0) S.bebidas.push(b); else S.bebidas[i] = b; }
  Object.assign(S.ajustes, cambios.ajustes);
  if (cambios.registros || cambios.borrar) sincronizarLuego();
  return true;
}
async function recargar() {
  const d = await D.cargar();
  Object.assign(S, d);
}

async function apuntar(id, noche) {
  const { hora, noche: hoy } = F.ahora();
  if (hoy !== S.hoy) { const eraHoy = noche === S.hoy; S.hoy = hoy; if (eraHoy) noche = hoy; }
  const b = bebida(id), ctx = contexto(noche), t = Date.now();
  const previos = deNoche(noche);
  const r = {
    id: uuid(), bebida: id, noche, hora: noche === hoy ? hora : previos.at(-1)?.hora || '22:00', cantidad: 1,
    precio: precioDe(b, ctx.sitio), sitio: ctx.sitio, gente: [...ctx.gente], creado: t, tocado: t,
  };
  const antes = [limiteDe('semana'), limiteDe('mes')];
  if (!(await guardar({ registros: [r] }))) return;
  pintar();
  encender(id);
  avisar(`${esc(b.nombre)} ${noche === hoy ? 'en la cuenta' : `el ${F.corto(noche)}`}`, {
    detalle: avisoLimite(antes),
    acciones: [
      { texto: 'Detalles', fn: () => abrirRegistro(r.id) },
      { texto: 'Deshacer', fuerte: true, fn: () => deshacerAlta(r) },
    ],
  });
  revisarLogros();
  if (noche === hoy) avisarGrupo(r);
}
async function deshacerAlta(r) {
  if (!(await guardar({ borrar: [r.id] }))) return;
  callarGrupo(r.id);
  pintar(); revisarLogros();
  avisar(`${esc(bebida(r.bebida).nombre)}: quitada de la cuenta`);
}
function avisoLimite(antes) {
  const orden = { bien: 0, cerca: 1, tope: 2, pasado: 3 };
  return ['semana', 'mes'].map((t, i) => {
    const l = limiteDe(t);
    if (!l || !antes[i] || orden[l.nivel] <= orden[antes[i].nivel]) return '';
    const cual = t === 'semana' ? 'semanal' : 'mensual';
    if (l.nivel === 'pasado') return `Has pasado tu límite ${cual} de ${l.limite}.`;
    if (l.nivel === 'tope') return `Has llegado a tu límite ${cual}: ${l.limite}.`;
    return `Te ${l.limite - l.usado === 1 ? 'queda 1' : `quedan ${l.limite - l.usado}`} para tu límite ${cual}.`;
  }).filter(Boolean).join(' ');
}

// ---------- avisos y logros ----------
let relojAviso, accionesAviso = [];
function avisar(txt, { detalle = '', acciones = [], error = false } = {}) {
  clearTimeout(relojAviso);
  accionesAviso = acciones;
  const el = $('#aviso');
  el.className = `visible${error ? ' error' : ''}`;
  el.innerHTML = `<div class="aviso-txt"><strong>${txt}</strong>${detalle ? `<span>${esc(detalle)}</span>` : ''}</div>
    ${acciones.map((a, i) => `<button data-a="aviso" data-i="${i}" class="${a.fuerte ? 'fuerte' : ''}">${a.texto}</button>`).join('')}`;
  relojAviso = setTimeout(cerrarAviso, acciones.length ? 7000 : 3500);
}
function cerrarAviso() { clearTimeout(relojAviso); $('#aviso').className = ''; accionesAviso = []; }

let relojLogro;
async function revisarLogros(callado = false) {
  const res = evaluar(bebido(S.registros), inicio());
  const ganados = TODOS.filter((l) => res.get(l.id).fecha).map((l) => l.id);
  const vistos = S.ajustes.logrosVistos || [];
  const nuevos = ganados.filter((id) => !vistos.includes(id));
  if (nuevos.length || vistos.some((id) => !ganados.includes(id))) await guardar({ ajustes: { logrosVistos: ganados } });
  if (!nuevos.length || callado) return;
  const l = TODOS.find((x) => x.id === nuevos[0]);
  const el = $('#logro');
  el.innerHTML = `<button data-a="ir-logros">${icono('logros')}<span><small>${nuevos.length > 1 ? `${nuevos.length} logros nuevos` : 'Logro encendido'}</small><b>${esc(l.nombre)}</b><small>${nuevos.length > 1 ? 'y alguno más' : esc(l.texto)}</small></span></button>`;
  el.className = 'visible';
  clearTimeout(relojLogro);
  relojLogro = setTimeout(() => { el.className = ''; }, 5000);
}
function encender(id) {
  const b = $(`#hojas [data-a="apuntar"][data-id="${CSS.escape(id)}"]`) || $(`#vista [data-a="apuntar"][data-id="${CSS.escape(id)}"]`);
  if (!b) return;
  b.classList.remove('zas'); void b.offsetWidth; b.classList.add('zas');
  const mas = document.createElement('i'); mas.className = 'masuno'; mas.textContent = '+1'; mas.setAttribute('aria-hidden', 'true');
  b.append(mas); setTimeout(() => mas.remove(), 800);
  navigator.vibrate?.(15);
}

// ---------- piezas ----------
function lineaRegistro(r) {
  const b = bebida(r.bebida);
  const extra = [r.sitio, r.gente.length ? `con ${r.gente.join(', ')}` : ''].filter(Boolean).join(' · ');
  return `<li><button class="linea" data-a="editar" data-id="${esc(r.id)}" style="--c:var(--${colorDe(b.color)})">
    ${icono(b.icono)}<span class="l-hora">${r.hora}</span>
    <span class="l-nom"><b>${r.cantidad > 1 ? `${r.cantidad} × ` : ''}${esc(b.nombre)}</b>${extra ? `<small>${esc(extra)}</small>` : ''}</span>
    <span class="l-pre">${r.precio == null ? '' : C.euros(r.precio * r.cantidad)}</span></button></li>`;
}
function barraLimite(tipo, f) {
  const l = limiteDe(tipo, f);
  if (!l) return '';
  const resto = l.limite - l.usado;
  const txt = l.nivel === 'pasado' ? `Te has pasado por ${-resto}` : l.nivel === 'tope' ? 'Límite alcanzado' : resto === 1 ? 'Queda 1' : `Quedan ${resto}`;
  return `<div class="limite ${l.nivel}"><div class="limite-t"><span>${tipo === 'semana' ? 'Semana' : 'Mes'} <b>${l.usado}</b> de ${l.limite}</span><span class="limite-e">${l.nivel === 'bien' ? '' : '<i aria-hidden="true">!</i>'}${txt}</span></div>
    <div class="tubo" role="progressbar" aria-label="Límite ${tipo === 'semana' ? 'semanal' : 'mensual'}" aria-valuemin="0" aria-valuemax="${l.limite}" aria-valuenow="${Math.min(l.usado, l.limite)}" aria-valuetext="${l.usado} de ${l.limite}. ${txt}"><i style="width:${l.pct}%"></i></div></div>`;
}
const limites = (f) => barraLimite('semana', f) + barraLimite('mes', f);

// ---------- vista: barra ----------
const preguntaDetalle = () => `<div class="nota"><p><b>Novedad en tu grupo.</b> ¿Dejas que vean qué bebes y cuánto gastas? Nunca los sitios ni con quién.</p><button data-a="detalle" data-k="1">Sí, enseñarlo</button><button class="suave" data-a="detalle" data-k="">No</button></div>`;
const faltaDecidir = () => SERVIDOR && S.ajustes.grupo && S.ajustes.grupo.detalle === undefined;
function avisosBarra() {
  if (S.swNuevo) return `<div class="nota"><p><b>Hay una versión nueva.</b> Tus registros no se tocan.</p><button data-a="actualizar">Actualizar</button></div>`;
  if (esIOS && !instalada()) return `<div class="nota fuerte"><p><b>Instálame antes de apuntar.</b> Lo que guardes aquí, en Safari, no pasa a la app instalada.</p><button data-a="hoja" data-hoja="instalar">Cómo se hace</button></div>`;
  const primera = S.registros.reduce((m, r) => (!m || r.noche < m ? r.noche : m), null);
  if (C.tocaCopia(S.hoy, S.ajustes.ultimaCopia, primera, S.ajustes.copiaPospuesta)) {
    return `<div class="nota"><p><b>Toca copia de seguridad.</b> ${S.ajustes.ultimaCopia ? `La última es del ${F.corto(S.ajustes.ultimaCopia)}.` : 'Aún no has hecho ninguna.'}</p><button data-a="exportar">Guardar copia</button><button class="suave" data-a="posponer-copia">En 3 días</button></div>`;
  }
  if (faltaDecidir()) return preguntaDetalle();
  return '';
}
function vistaBarra() {
  const lista = activas(), firma = lista.map((b) => [b.id, b.nombre, b.icono, b.color].join()).join('|');
  const v = $('#vista');
  if (v.dataset.v !== 'barra' || v.dataset.firma !== firma) {
    v.innerHTML = `<header class="rotulo"><h1><span class="neon">La Penúltima</span>${SERVIDOR ? `<button data-a="ir" data-k="ajustes" aria-label="Ajustes">${icono('ajustes')}</button>` : ''}</h1><div id="noche"></div></header>
      <div id="notas"></div><div id="contexto"></div>
      <div class="carteles">${lista.map((b) => `<button class="cartel" data-a="apuntar" data-id="${esc(b.id)}" style="--c:var(--${colorDe(b.color)})">
        ${icono(b.icono)}<span class="c-num"></span><span class="c-nom">${esc(b.nombre)}</span><span class="c-pre"></span></button>`).join('')}
        <button class="cartel nuevo" data-a="nueva-bebida">${icono('mas')}<span class="c-nom">Otra bebida</span></button></div>
      <div id="limites"></div><section class="ticket" id="ticket"></section>`;
    v.dataset.v = 'barra'; v.dataset.firma = firma;
  }
  const regs = deNoche(S.hoy), tot = C.totales(regs), vasos = C.totales(bebido(regs)).unidades, ctx = contexto(S.hoy);
  $('#noche').innerHTML = `<span class="n-fecha">Noche del ${F.largo(S.hoy)}</span><span class="n-num" aria-label="${bebidasTxt(vasos)} esta noche">${vasos}</span>`;
  $('#notas').innerHTML = avisosBarra();
  $('#contexto').innerHTML = `<button class="ctx" data-a="hoja" data-hoja="contexto">
    <span class="${ctx.sitio ? 'puesto' : ''}">${icono('sitio')}<em>${esc(ctx.sitio || '¿Dónde?')}</em></span>
    <span class="${ctx.gente.length ? 'puesto' : ''}">${icono('gente')}<em>${esc(ctx.gente.join(', ') || '¿Con quién?')}</em></span></button>`;
  for (const b of lista) {
    const el = $(`.cartel[data-id="${CSS.escape(b.id)}"]`, v);
    const n = regs.filter((r) => r.bebida === b.id).reduce((s, r) => s + r.cantidad, 0), p = precioDe(b, ctx.sitio);
    $('.c-num', el).textContent = n || '';
    $('.c-pre', el).textContent = p == null ? '' : C.eurosUd(p);
    el.classList.toggle('on', n > 0);
    el.setAttribute('aria-label', `Apuntar ${b.nombre}${p == null ? '' : `, ${C.eurosUd(p)}`}. Esta noche: ${n}`);
  }
  $('#limites').innerHTML = limites(S.hoy) || (S.registros.length ? '<button class="enlace" data-a="hoja" data-hoja="limites">Poner un límite semanal o mensual</button>' : '');
  $('#ticket').innerHTML = `<h2>La cuenta de esta noche</h2>${regs.length
    ? `<ul>${[...regs].reverse().map(lineaRegistro).join('')}</ul><p class="t-total"><span>${cuentaTxt(regs)}</span><b>${tot.centimos ? C.euros(tot.centimos) : ''}</b></p>`
    : '<p class="vacio">Nada todavía. Toca un cartel y queda apuntado con la hora.</p>'}
    <button class="enlace" data-a="hoja-dia" data-noche="${F.sumarDias(S.hoy, -1)}">¿Se te olvidó algo anoche?</button>`;
}

// ---------- vista: calendario ----------
function vistaCalendario() {
  S.mes ||= `${S.hoy.slice(0, 7)}-01`;
  const { desde, hasta } = F.periodo('mes', S.mes), n = C.porNoche(bebido(S.registros)), ini = inicio();
  const delMes = C.entre(S.registros, desde, hasta), tot = C.totales(delMes);
  let celdas = '';
  for (let f = F.lunesDe(desde); f < desde; f = F.sumarDias(f, 1)) celdas += '<span></span>';
  for (let f = desde; f <= hasta; f = F.sumarDias(f, 1)) {
    const q = n.get(f) || 0, futuro = f > S.hoy, seco = !q && !futuro && f >= ini && f < S.hoy;
    celdas += `<button class="dia n${C.nivelDia(q)}${f === S.hoy ? ' hoy' : ''}${seco ? ' seco' : ''}" ${futuro ? 'disabled' : ''} data-a="hoja-dia" data-noche="${f}" ${f === S.hoy ? 'aria-current="date"' : ''}
      aria-label="${F.largo(f)}: ${q ? bebidasTxt(q) : futuro ? 'por venir' : 'sin bebidas'}"><span>${F.diaMes(f)}</span><b>${q || ''}</b></button>`;
  }
  const esteMes = S.mes.slice(0, 7) === S.hoy.slice(0, 7);
  $('#vista').innerHTML = `<header class="cab"><h1>Calendario</h1>${esteMes ? '' : '<button class="pastilla" data-a="mes-hoy">Hoy</button>'}</header>
    <div class="nav-per"><button data-a="mes" data-n="-1" aria-label="Mes anterior">${icono('izq')}</button><h2 aria-live="polite">${mayus(F.mesAnio(S.mes))}</h2><button data-a="mes" data-n="1" aria-label="Mes siguiente" ${esteMes ? 'disabled' : ''}>${icono('der')}</button></div>
    <div class="cal"><div class="dias-sem" aria-hidden="true">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<span>${d}</span>`).join('')}</div><div class="dias">${celdas}</div></div>
    <div class="leyenda"><span>Bebidas por noche</span>${C.NIVELES.map((t, i) => `<span><i class="dia n${i}${i ? '' : ' seco'}"></i>${t}</span>`).join('')}</div>
    <p class="cal-tot"><b>${cuentaTxt(delMes)}</b>${tot.centimos ? ` y <b>${C.euros(tot.centimos)}</b>` : ''} en ${F.mesAnio(S.mes).split(' ')[0]}</p>
    <p class="pie-nota">Toca un día para verlo, corregirlo o añadir algo. Lo de antes de las 6:00 está en la noche anterior.</p>`;
}

// ---------- vista: resumen ----------
function grafico(regs, tipo, desde, hasta) {
  const n = C.porNoche(regs), cols = [];
  if (tipo === 'anio') {
    for (let m = desde; m <= hasta; m = F.sumarMeses(m, 1)) {
      let v = 0; for (const [f, q] of n) if (f.slice(0, 7) === m.slice(0, 7)) v += q;
      cols.push({ v, et: F.mesCorto(m).slice(0, 1).toUpperCase(), nom: F.mesAnio(m), a: `data-a="ver-mes" data-f="${m}"`, fut: m > S.hoy });
    }
  } else {
    for (let f = desde; f <= hasta; f = F.sumarDias(f, 1)) {
      const d = F.diaMes(f);
      cols.push({ v: n.get(f) || 0, et: tipo === 'semana' ? 'LMXJVSD'[cols.length] : d === 1 || d % 5 === 0 ? d : '', nom: F.largo(f), a: `data-a="hoja-dia" data-noche="${f}"`, fut: f > S.hoy });
    }
  }
  const max = Math.max(1, ...cols.map((c) => c.v));
  let marcado = false;
  return `<div class="grafico ${tipo}" role="group" aria-label="Bebidas por ${tipo === 'anio' ? 'mes' : 'noche'}">${cols.map((c) => {
    const ver = c.v && (tipo !== 'mes' || (c.v === max && !marcado)); if (ver && c.v === max) marcado = true;
    return `<button ${c.a} ${c.fut ? 'disabled' : ''} aria-label="${c.nom}: ${bebidasTxt(c.v)}"><span class="col"><b>${ver ? c.v : ''}</b><i style="--h:${c.v / max}"></i></span><small>${c.et}</small></button>`;
  }).join('')}</div>`;
}
function listaRanking(regs) {
  const r = C.ranking(regs, S.orden), max = r[0]?.unidades || 1;
  const vacio = { bebida: 'Nada apuntado en este periodo.', sitio: 'Aún no has puesto ningún sitio en este periodo.', gente: 'Aún no has puesto con quién estabas en este periodo.' };
  return `<div class="segmentos" role="group" aria-label="Ranking de">${[['bebida', 'Bebidas'], ['sitio', 'Sitios'], ['gente', 'Con quién']].map(([k, t]) => `<button data-a="orden" data-k="${k}" aria-pressed="${S.orden === k}">${t}</button>`).join('')}</div>
    ${r.length ? `<ol class="ranking">${r.slice(0, 10).map((x) => {
    const b = S.orden === 'bebida' ? bebida(x.clave) : null;
    return `<li>${b ? `<span class="r-ico" style="--c:var(--${colorDe(b.color)})">${icono(b.icono)}</span>` : ''}<span class="r-nom">${esc(b ? b.nombre : x.nombre)}</span><span class="r-val"><b>${x.unidades}</b> en ${plural(x.noches, 'noche', 'noches')}</span><i style="width:${(x.unidades / max) * 100}%"></i></li>`;
  }).join('')}</ol>${r.length > 10 ? `<p class="pie-nota">Y ${r.length - 10} más.</p>` : ''}` : `<p class="vacio">${vacio[S.orden]}</p>`}`;
}
function vistaResumen() {
  S.fecha ||= S.hoy;
  const { desde, hasta } = F.periodo(S.tipo, S.fecha), todo = C.entre(S.registros, desde, hasta), regs = bebido(todo), t = { ...C.totales(todo), unidades: C.totales(regs).unidades }, humo = cigarros(todo);
  const ini = inicio(), r = C.rachas(bebido(S.registros), ini, S.hoy, desde, hasta), actual = S.hoy <= hasta;
  $('#vista').innerHTML = `<header class="cab"><h1>Resumen</h1></header>
    <div class="segmentos" role="group" aria-label="Periodo">${[['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año']].map(([k, n]) => `<button data-a="tipo" data-k="${k}" aria-pressed="${S.tipo === k}">${n}</button>`).join('')}</div>
    <div class="nav-per"><button data-a="periodo" data-n="-1" aria-label="Anterior">${icono('izq')}</button><h2 aria-live="polite">${mayus(F.tituloPeriodo(S.tipo, S.fecha))}${S.tipo === 'anio' && desde === F.INICIO ? '<small class="desde">desde el 26 dic 2026</small>' : ''}</h2><button data-a="periodo" data-n="1" aria-label="Siguiente" ${actual ? 'disabled' : ''}>${icono('der')}</button></div>
    <section class="cifras"><div class="grande"><b>${t.unidades}</b><span>${t.unidades === 1 ? 'bebida' : 'bebidas'}</span></div>
      <div><b>${C.euros(t.centimos)}</b><span>${t.sinPrecio ? `gastado, ${t.sinPrecio} sin precio` : 'gastado'}</span></div>
      <div><b>${r.cerrados ? r.secos : '–'}</b><span>${r.cerrados ? `de ${plural(r.cerrados, 'día', 'días')} sin beber` : 'días sin beber'}</span></div>
      ${humo ? `<div><b>${humo}</b><span>${humo === 1 ? 'cigarro' : 'cigarros'}, ${C.euros(C.totales(todo.filter(aparte)).centimos)}</span></div>` : ''}</section>
    ${grafico(regs, S.tipo, desde, hasta)}
    ${S.tipo !== 'anio' ? barraLimite(S.tipo, S.fecha) || '<button class="enlace" data-a="hoja" data-hoja="limites">Poner un límite</button>' : ''}
    <section class="panel"><h2>Racha bebiendo</h2><div class="rachas"><div><b>${r.actual}</b><span>racha actual</span></div><div><b>${r.larga}</b><span>racha más larga</span></div></div>
      <p class="pie-nota">En días seguidos, desde el ${F.cortoAnio(ini)}. Hoy suma en cuanto apuntas algo; si no, la racha se corta a las 6:00.</p></section>
    <section class="panel"><h2>Ranking</h2><div id="ranking">${listaRanking(regs)}</div></section>`;
}

// ---------- vista: logros ----------
const ICONO_LOGRO = { cana: 'cana', tercio: 'tercio', vino: 'vino', cubata: 'cubata', chupito: 'chupito', jager: 'bomba', carta: 'carta', ruta: 'sitio', mapa: 'sitio', casa: 'casa', panda: 'gente', uyc: 'gente', meses: 'meses' };
function vistaLogros() {
  const ini = inicio(), res = evaluar(bebido(S.registros), ini), ganados = TODOS.filter((l) => res.get(l.id).fecha).length;
  const cerca = TODOS.filter((l) => !res.get(l.id).fecha && res.get(l.id).valor).sort((a, b) => res.get(b.id).valor / b.meta - res.get(a.id).valor / a.meta)[0];
  $('#vista').innerHTML = `<header class="cab"><h1>Logros</h1><span class="cuenta"><b>${ganados}</b> de ${TODOS.length}</span></header>
    ${cerca ? `<p class="cerca">El más cercano: <b>${cerca.nombre}</b>, vas por ${res.get(cerca.id).valor} de ${cerca.meta}.</p>` : `<p class="cerca">Cada letrero se enciende cuando lo consigues.</p>`}
    ${LOGROS.map((g) => `<section><h2 class="sub">${g.grupo}</h2><ul class="letreros">${g.lista.map((l) => {
    const { valor, fecha } = res.get(l.id), v = Math.min(valor, l.meta);
    return `<li class="${fecha ? 'on' : ''}"><span class="letrero">${ICONO_LOGRO[l.id] ? icono(ICONO_LOGRO[l.id]) : l.id === 'siempre' ? '×100' : l.meta}</span><b>${l.nombre}</b><small>${l.texto}</small>
      ${fecha ? `<small class="fecha">${F.corto(fecha)}</small>` : `<span class="mini" role="img" aria-label="${v} de ${l.meta}"><i style="width:${(v / l.meta) * 100}%"></i></span><small class="fecha">${v} de ${l.meta}</small>`}</li>`;
  }).join('')}</ul></section>`).join('')}
    <p class="pie-nota">Cuentan desde el ${F.cortoAnio(ini)} y no se reinician en enero. Ninguno depende de cuánto bebas en una noche.</p>`;
}

// ---------- vista: grupo ----------
function vistaGrupo() {
  const g = S.ajustes.grupo, v = $('#vista');
  if (!g) {
    v.innerHTML = `<header class="cab"><h1>Grupo</h1></header>
      <section class="panel"><h2>Haz un ranking con tus amigos</h2><p>Crea un grupo y pásales el código, o entra con el que te hayan dado. Cada uno necesita la app en su móvil.</p>
        <div class="dos"><button class="boton lleno" data-a="hoja-grupo" data-crear="1">Crear grupo</button><button class="boton" data-a="hoja-grupo">Tengo un código</button></div></section>
      <section class="panel"><h2>Qué verán de ti</h2><p>Tu apodo, tus totales de noches ya acabadas y, si quieres, qué bebes, cuánto gastas y un aviso cuando apuntes algo.</p><p>Nunca los sitios ni con quién estabas.</p></section>`;
    return;
  }
  const datos = S.ajustes.grupoDatos, ayer = F.sumarDias(S.hoy, -1), anio = F.temporada(S.hoy), clase = G.CLASES.find((c) => c.id === S.clase);
  const lista = G.clasificar(datos?.miembros || [], S.clase, ayer), max = Math.max(1, ...lista.map((x) => x.valor));
  const cual = { mes: `Bebidas en ${F.mesAnio(ayer)}`, anio: `Bebidas en ${anio}`, sitios: `Sitios distintos en ${anio}`, variedad: `Bebidas distintas en ${anio}`, racha: `Más días seguidos bebiendo en ${anio}` }[S.clase];
  const sinPermiso = g.recibe !== 'no' && G.permiso() !== 'granted';
  v.innerHTML = `<header class="cab"><h1>${esc(datos?.nombre || g.nombre)}</h1></header>
    ${faltaDecidir() ? preguntaDetalle() : ''}
    <div class="segmentos cinco" role="group" aria-label="Clasificación">${G.CLASES.map((c) => `<button data-a="clase" data-k="${c.id}" aria-pressed="${S.clase === c.id}">${c.nombre}</button>`).join('')}</div>
    <section class="panel"><h2>${cual}</h2>${lista.length ? `<ol class="ranking podio">${lista.map((x) => `<li class="${x.id === g.id ? 'yo' : ''}"><button data-a="persona" data-id="${esc(x.id)}"><span class="puesto">${x.valor ? x.puesto : '–'}</span><span class="r-nom">${esc(x.apodo)}${x.id === g.id ? ' <small>(tú)</small>' : ''}${x.atrasado ? `<small class="viejo">${x.hasta ? `datos hasta el ${F.corto(x.hasta)}` : 'aún sin datos'}</small>` : ''}</span><span class="r-val"><b>${x.valor}</b> ${x.valor === 1 ? clase.uno : clase.varios}</span>${icono('der')}</button><i style="width:${(x.valor / max) * 100}%"></i></li>`).join('')}</ol>` : '<p class="vacio">Cargando el grupo…</p>'}
      <p class="pie-nota">Toca un nombre para ver qué ha bebido y gastado. Cada noche entra a las 6:00.${S.sinRed ? ' Ahora no hay conexión: ves lo último que llegó.' : ''}</p></section>
    <section class="panel"><h2>Avisos</h2><p>Recibir un aviso cuando alguien del grupo apunte</p>
      <div class="segmentos" role="group" aria-label="Recibir avisos">${[['todas', 'Cada bebida'], ['primera', 'La primera'], ['no', 'Nada']].map(([k, t]) => `<button data-a="recibe" data-k="${k}" aria-pressed="${g.recibe === k}">${t}</button>`).join('')}</div>
      ${sinPermiso ? '<p class="pie-nota ojo">El móvil no deja mostrar avisos de esta app. Vuelve a elegir una opción o actívalos en Ajustes del iPhone, Notificaciones, La Penúltima.</p>' : ''}
      <p class="sep">Avisar al grupo cuando apunte yo</p>
      <div class="segmentos" role="group" aria-label="Avisar al grupo">${[['1', 'Sí'], ['', 'No']].map(([k, t]) => `<button data-a="avisa" data-k="${k}" aria-pressed="${!!g.avisa === !!k}">${t}</button>`).join('')}</div>
      <p class="pie-nota">Tardan unos 10 segundos en salir, por si le das a Deshacer.</p></section>
    <section class="panel"><h2>Qué ve el grupo de ti</h2><p>Enseñar qué bebes y cuánto gastas</p>
      <div class="segmentos" role="group" aria-label="Enseñar qué bebo y cuánto gasto">${[['1', 'Sí'], ['', 'No']].map(([k, t]) => `<button data-a="detalle" data-k="${k}" aria-pressed="${!!g.detalle === !!k}">${t}</button>`).join('')}</div>
      <p class="pie-nota">Solo totales del mes y del año, de noches ya acabadas. Nunca los sitios, las horas, con quién estabas ni los cigarros.</p></section>
    <section class="panel"><h2>Invitar</h2><p>Quien tenga este código puede entrar. Pásalo solo a tus amigos.</p><p class="codigo">${G.verCodigo(g.codigo)}</p><button class="boton lleno" data-a="invitar">Enviar invitación</button></section>
    ${datos?.creo && datos.miembros.length > 1 ? `<section class="panel"><h2>Quitar a alguien</h2><ul class="filas">${datos.miembros.filter((m) => m.id !== g.id).map((m) => `<li><button data-a="quitar-miembro" data-id="${esc(m.id)}"><span>${esc(m.apodo)}</span><em>Quitar</em></button></li>`).join('')}</ul></section>` : ''}
    <button class="boton peligro salir" data-a="salir-grupo">Salir del grupo</button>`;
}

// ---------- grupo: conexión ----------
const minutosDesde = (r) => (Date.now() - new Date(`${F.fechaReal(r.noche, r.hora)}T${r.hora}`).getTime()) / 60000;
let relojSinc, sincronizando = false, repetir = false;
function sincronizarLuego() { if (SERVIDOR && S.ajustes.grupo) { clearTimeout(relojSinc); relojSinc = setTimeout(sincronizar, 1000); } }
async function sincronizar() {
  const g = S.ajustes.grupo;
  clearTimeout(relojSinc); relojSinc = 0;
  if (!SERVIDOR || !g) return;
  if (sincronizando) { repetir = true; return; }
  sincronizando = true;
  try {
    const totales = C.totalesGrupo(bebido(S.registros), S.hoy), cambios = {};
    // proximos: contando esta noche. El servidor lo guarda y lo enseña a las 6:00, aunque no se vuelva a abrir la app.
    const proximos = C.totalesGrupo(bebido(S.registros), F.sumarDias(S.hoy, 1));
    if (g.detalle) for (const [t, h] of [[totales, S.hoy], [proximos, F.sumarDias(S.hoy, 1)]]) t.detalle = C.detalleGrupo(bebido(S.registros), h, (id) => bebida(id).nombre);
    const enviado = JSON.stringify([totales, proximos]);
    if (enviado !== g.enviado) Object.assign(cambios, { totales, proximos });
    if (g.recibe !== 'no' && G.permiso() === 'granted') { // el sistema puede renovar la dirección de avisos
      try { const s = await G.suscribir(g.publica); if (s.endpoint !== g.endpoint) cambios.suscripcion = s; } catch (e) { console.warn('avisos', e); }
    }
    if (Object.keys(cambios).length) await G.api('PUT', `/${g.codigo}/yo`, cambios, g);
    const datos = await G.api('GET', `/${g.codigo}`, null, g);
    if (S.ajustes.grupo?.id !== g.id) return;
    S.sinRed = false;
    await guardar({ ajustes: { grupoDatos: datos, grupo: { ...S.ajustes.grupo, enviado, ...(cambios.suscripcion ? { endpoint: cambios.suscripcion.endpoint } : {}) } } });
  } catch (e) {
    if (e.estado === 401 && S.ajustes.grupo?.id === g.id) { await olvidarGrupo(); avisar('Ya no estás en el grupo', { detalle: 'Tus registros siguen aquí.' }); } else { S.sinRed = true; if (!(e instanceof G.ErrorGrupo)) console.error(e); }
  } finally { sincronizando = false; }
  if (repetir) { repetir = false; return sincronizar(); } // algo cambió mientras se enviaba
  if (S.pestana === 'grupo' && !hoja()) pintar();
}
async function olvidarGrupo() {
  await guardar({ ajustes: { grupo: null, grupoDatos: null } });
  G.desuscribir().catch(() => {});
  if (S.pestana === 'grupo' && !hoja()) pintar();
}
const porAvisar = new Map();
async function avisarGrupo(r) {
  const g = S.ajustes.grupo;
  if (!SERVIDOR || !g?.avisa || aparte(r)) return;
  porAvisar.set(r.id, r);
  try {
    await G.api('POST', `/${g.codigo}/avisos`, { id: r.id, bebida: bebida(r.bebida).nombre, noche: r.noche }, g);
    if (!S.registros.some((x) => x.id === r.id)) callarGrupo(r.id); // se deshizo mientras se enviaba
    porAvisar.delete(r.id);
  } catch (e) { if (e.estado) porAvisar.delete(r.id); } // sin red: se reintenta al volver la cobertura
}
function callarGrupo(id) {
  porAvisar.delete(id);
  const g = S.ajustes.grupo;
  if (SERVIDOR && g?.avisa) G.api('DELETE', `/${g.codigo}/avisos/${id}`, null, g).catch(() => {});
}
addEventListener('online', () => {
  for (const r of porAvisar.values()) if (minutosDesde(r) <= 30) avisarGrupo(r); else porAvisar.delete(r.id);
  sincronizar();
});
async function entrarGrupo() {
  const h = hoja(), d = h.d, apodo = d.apodo.trim(), codigo = G.limpiarCodigo(d.codigo);
  if (d.crear && !d.nombre.trim()) return fallo('Ponle un nombre al grupo.', 'f-grupo');
  if (!d.crear && codigo.length !== 10) return fallo('El código tiene 10 letras y números.', 'f-codigo');
  if (!apodo) return fallo('Pon tu apodo.', 'f-apodo');
  d.espera = true; h.error = ''; pintarHoja();
  let r;
  try { r = await G.api('POST', d.crear ? '' : `/${codigo}/entrar`, d.crear ? { nombre: d.nombre, apodo } : { apodo }); } catch (e) {
    d.espera = false; h.error = e.message; if (hoja() === h) pintarHoja();
    return;
  }
  await guardar({ ajustes: { grupo: { codigo: r.codigo, nombre: r.nombre, id: r.id, clave: r.clave, publica: r.publica, avisa: d.avisa, detalle: d.detalle, recibe: 'no' }, grupoDatos: null } });
  cerrarHoja(true); pintar();
  avisar(d.crear ? 'Grupo creado' : `Ya estás en ${esc(r.nombre)}`, { detalle: 'Elige abajo si quieres recibir avisos.' });
  sincronizar();
}
async function cambiarDetalle(si) {
  if (!await guardar({ ajustes: { grupo: { ...S.ajustes.grupo, detalle: si } } })) return;
  pintar(); avisar(si ? 'El grupo ya puede ver qué bebes y gastas' : 'El grupo no verá qué bebes ni qué gastas');
  sincronizar();
}
async function cambiarRecibe(recibe) {
  const g = S.ajustes.grupo, cambios = { recibe };
  try {
    if (recibe !== 'no') {
      if (!G.puedeAvisos()) return avisar(instalada() ? 'Este móvil no admite avisos' : 'Primero instala la app', { detalle: instalada() ? 'Hace falta iOS 16.4 o posterior.' : 'Los avisos solo llegan abriéndola desde su icono.' });
      if ((await Notification.requestPermission()) !== 'granted') return avisar('Los avisos están bloqueados', { detalle: 'Actívalos en Ajustes del iPhone, Notificaciones, La Penúltima.' });
      cambios.suscripcion = await G.suscribir(g.publica);
    } else cambios.suscripcion = null;
    await G.api('PUT', `/${g.codigo}/yo`, cambios, g);
    if (recibe === 'no') await G.desuscribir();
    await guardar({ ajustes: { grupo: { ...S.ajustes.grupo, recibe, endpoint: cambios.suscripcion?.endpoint || null } } });
    pintar(); avisar(recibe === 'no' ? 'Avisos quitados' : 'Avisos activados');
  } catch (e) { console.warn(e); avisar(e instanceof G.ErrorGrupo ? esc(e.message) : 'No se han podido activar los avisos', { error: true }); }
}
async function invitar() {
  const g = S.ajustes.grupo, enlace = new URL('./', location.href).href.split(/[?#]/)[0];
  const text = `Únete a «${g.nombre}» en La Penúltima.\n1. Abre ${enlace} en Safari, toca Compartir y «Añadir a pantalla de inicio».\n2. Ábrela desde el icono, entra en Grupo y pon este código: ${G.verCodigo(g.codigo)}`;
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); avisar('Invitación copiada', { detalle: 'Pégala en el chat.' }); } catch { avisar(`El código es ${G.verCodigo(g.codigo)}`); }
}

// ---------- vista: ajustes ----------
function vistaAjustes() {
  const a = S.ajustes, p = pruebas();
  $('#vista').innerHTML = `<header class="cab"><h1>Ajustes</h1></header>
    <section class="panel"><h2>Bebidas</h2><ul class="filas">${activas().map((b) => `<li><button data-a="editar-bebida" data-id="${esc(b.id)}" style="--c:var(--${colorDe(b.color)})">${icono(b.icono, 'neon-i')}<span>${esc(b.nombre)}</span><em>${b.precio == null ? '' : C.eurosUd(b.precio)}</em>${icono('der', 'fl')}</button></li>`).join('')}</ul>
      <button class="boton" data-a="nueva-bebida">Crear bebida</button></section>
    <section class="panel"><h2>Límites</h2><ul class="filas"><li><button data-a="hoja" data-hoja="limites"><span>Semanal</span><em>${a.limiteSemana || 'Sin límite'}</em>${icono('der', 'fl')}</button></li><li><button data-a="hoja" data-hoja="limites"><span>Mensual</span><em>${a.limiteMes || 'Sin límite'}</em>${icono('der', 'fl')}</button></li></ul></section>
    <section class="panel"><h2>Copia de seguridad</h2><p>${a.ultimaCopia ? `Última copia: ${F.cortoAnio(a.ultimaCopia)}.` : 'Aún no has hecho ninguna copia.'} Es la única forma de recuperar tus registros si pierdes el móvil o quitas la app.</p>
      <div class="dos"><button class="boton lleno" data-a="exportar">Exportar</button><button class="boton" data-a="importar">Importar</button></div></section>
    <section class="panel"><h2>Pruebas</h2><p>${p.length ? `Tienes ${plural(p.length, 'registro', 'registros')} de antes del 26 de diciembre de 2026.` : 'No hay registros de antes del 26 de diciembre de 2026.'} Desde esa noche todo cuenta y no se borra.</p>
      <button class="boton peligro" data-a="borrar-pruebas" ${p.length ? '' : 'disabled'}>Borrar lo anterior al 26 de diciembre</button></section>
    <section class="panel"><h2>La app</h2><ul class="filas quietas">
      <li><span>Almacenamiento</span><em>${S.protegido ? 'Protegido' : S.protegido === false ? (instalada() ? 'Sin garantía del sistema' : 'Se protege al instalarla') : 'Comprobando'}</em></li>
      <li><span>Registros guardados</span><em>${S.registros.length}</em></li><li><span>Versión</span><em>${esc(S.version || 'sin instalar')}</em></li></ul>
      ${instalada() ? '' : '<button class="boton" data-a="hoja" data-hoja="instalar">Cómo instalarla</button>'}
      ${S.swNuevo ? '<button class="boton lleno" data-a="actualizar">Actualizar a la versión nueva</button>' : ''}
      <p class="pie-nota">${S.ajustes.grupo ? 'Tus registros solo están en este móvil. Tu grupo ve tu apodo, tus totales y, si lo tienes activado, qué bebes, cuánto gastas y qué acabas de apuntar.' : 'Tus datos solo están en este móvil. La app no envía nada a ningún sitio.'}</p></section>`;
}

const VISTAS = { barra: ['Barra', vistaBarra], calendario: ['Calendario', vistaCalendario], resumen: ['Resumen', vistaResumen], logros: ['Logros', vistaLogros], grupo: ['Grupo', vistaGrupo], ajustes: ['Ajustes', vistaAjustes] };
function pintar() {
  const v = $('#vista');
  VISTAS[S.pestana][1]();
  if (S.pestana !== 'barra') { v.dataset.v = S.pestana; delete v.dataset.firma; }
  $('#nav').innerHTML = Object.entries(VISTAS).filter(([k]) => k !== (SERVIDOR ? 'ajustes' : 'grupo')).map(([k, [n]]) => `<button data-a="ir" data-k="${k}" ${S.pestana === k ? 'aria-current="page"' : ''}>${icono(k)}<span>${n}</span></button>`).join('');
  if (S.hojas.length) pintarHoja();
}
function ir(k) { S.pestana = k; if (k === 'calendario') S.mes = null; if (k === 'resumen') S.fecha = null; if (k === 'grupo') sincronizar(); pintar(); scrollTo(0, 0); }

// ---------- hojas (paneles que suben desde abajo) ----------
const chips = (vals, sel, accion) => vals.map((v) => `<button type="button" class="chip" data-a="${accion}" data-v="${esc(v)}" aria-pressed="${sel(v)}">${esc(v)}</button>`).join('');
function camposDonde(d) {
  const sitios = C.recientes(S.registros, 'sitio'), gente = C.recientes(S.registros, 'gente', 12);
  const todos = [...d.gente.filter((g) => !gente.some((x) => C.clave(x) === C.clave(g))), ...gente];
  return `<div class="campo"><label for="f-sitio">Dónde</label><input id="f-sitio" data-campo="sitio" value="${esc(d.sitio)}" maxlength="60" autocomplete="off" autocapitalize="words" placeholder="Bar, casa…" enterkeyhint="done">
      ${sitios.length ? `<div class="chips">${chips(sitios, (v) => C.clave(v) === C.clave(d.sitio), 'chip-sitio')}</div>` : ''}</div>
    <div class="campo"><label for="f-gente">Con quién</label>${todos.length ? `<div class="chips">${chips(todos, (v) => d.gente.some((g) => C.clave(g) === C.clave(v)), 'chip-gente')}</div>` : ''}
      <div class="junto"><input id="f-gente" data-campo="genteNueva" value="${esc(d.genteNueva || '')}" maxlength="60" autocomplete="off" autocapitalize="words" placeholder="Añadir nombre" enterkeyhint="done"><button type="button" class="boton" data-a="mas-gente">Añadir</button></div></div>`;
}
const HOJAS = {
  registro(d) {
    const real = F.esFecha(d.noche) && F.esHora(d.hora) ? F.fechaReal(d.noche, d.hora) : null;
    return { titulo: d.nuevo ? 'Añadir bebida' : 'Corregir', cuerpo: `
      <div class="campo"><span class="et">Bebida</span><div class="chips">${S.bebidas.filter((b) => !b.borrada || b.id === d.bebida).map((b) => `<button type="button" class="chip con-ico" style="--c:var(--${colorDe(b.color)})" data-a="chip-bebida" data-v="${esc(b.id)}" aria-pressed="${b.id === d.bebida}">${icono(b.icono)}${esc(b.nombre)}</button>`).join('')}</div></div>
      <div class="dos"><div class="campo"><span class="et">Cantidad</span><div class="paso"><button type="button" data-a="paso" data-n="-1" aria-label="Quitar una" ${d.cantidad <= 1 ? 'disabled' : ''}>−</button><output aria-live="polite">${d.cantidad}</output><button type="button" data-a="paso" data-n="1" aria-label="Sumar una" ${d.cantidad >= 99 ? 'disabled' : ''}>+</button></div></div>
        <div class="campo"><label for="f-precio">Precio de cada una (€)</label><input id="f-precio" data-campo="precio" inputmode="decimal" value="${esc(d.precio)}" placeholder="Sin precio" autocomplete="off" enterkeyhint="done"></div></div>
      ${camposDonde(d)}
      <div class="dos"><div class="campo"><label for="f-noche">Noche del</label><input id="f-noche" type="date" data-campo="noche" value="${esc(d.noche)}" max="${S.hoy}"></div>
        <div class="campo"><label for="f-hora">Hora</label><input id="f-hora" type="time" data-campo="hora" value="${esc(d.hora)}"></div></div>
      <p class="pie-nota" id="pista-hora">${real && real !== d.noche ? `Fue ya de madrugada, el ${F.largo(real)}, y cuenta para la noche del ${F.largo(d.noche)}.` : ''}</p>`,
    pie: `${d.nuevo ? '' : '<button class="boton peligro" data-a="borrar-registro">Borrar</button>'}<button class="boton lleno" data-a="guardar-registro">Guardar</button>` };
  },
  dia(d) {
    const regs = deNoche(d.noche), t = C.totales(regs);
    return { titulo: mayus(F.largo(d.noche)), cuerpo: `
      ${regs.length ? `<div class="ticket"><ul>${regs.map(lineaRegistro).join('')}</ul><p class="t-total"><span>${cuentaTxt(regs)}</span><b>${t.centimos ? C.euros(t.centimos) : ''}</b></p></div>` : `<p class="vacio">${d.noche === S.hoy ? 'Nada todavía esta noche.' : 'Noche sin beber. Si se te olvidó algo, añádelo aquí.'}</p>`}
      <h3>Sumar una</h3><div class="minis">${activas().map((b) => `<button data-a="apuntar" data-id="${esc(b.id)}" data-noche="${d.noche}" style="--c:var(--${colorDe(b.color)})">${icono(b.icono)}<span>${esc(b.nombre)}</span></button>`).join('')}</div>`,
    pie: `<button class="boton" data-a="nuevo-registro" data-noche="${d.noche}">Añadir con detalles</button>` };
  },
  contexto(d) {
    return { titulo: 'Esta noche', cuerpo: `<p>Se pone solo en lo que apuntes a partir de ahora, hasta las 6:00.</p>${camposDonde(d)}`,
      pie: '<button class="boton" data-a="vaciar-contexto">Vaciar</button><button class="boton lleno" data-a="guardar-contexto">Guardar</button>' };
  },
  bebida(d) {
    return { titulo: d.nuevo ? 'Crear bebida' : 'Editar bebida', cuerpo: `
      <div class="campo"><label for="f-nombre">Nombre</label><input id="f-nombre" data-campo="nombre" value="${esc(d.nombre)}" maxlength="24" autocomplete="off" autocapitalize="sentences" placeholder="Sidra" enterkeyhint="done"></div>
      <div class="campo"><label for="f-precio">${d.aparte ? 'Precio de cada uno (€)' : 'Precio habitual (€)'}</label><input id="f-precio" data-campo="precio" inputmode="decimal" value="${esc(d.precio)}" placeholder="Sin precio" autocomplete="off" enterkeyhint="done">${d.aparte ? '<p class="pie-nota">Una cajetilla de 20 a 6,50 € sale a unos 0,32 € el cigarro. Suma al gasto, pero no cuenta como bebida.</p>' : ''}</div>
      <div class="campo"><span class="et">Dibujo</span><div class="rejilla" style="--c:var(--${colorDe(d.color)})">${ICONOS_BEBIDA.map((i) => `<button type="button" data-a="elige-icono" data-v="${i}" aria-label="${NOMBRE_ICONO[i]}" aria-pressed="${d.icono === i}">${icono(i)}</button>`).join('')}</div></div>
      <div class="campo"><span class="et">Color del neón</span><div class="rejilla colores">${Object.entries(COLORES).map(([k, n]) => `<button type="button" data-a="elige-color" data-v="${k}" style="--c:var(--${k})" aria-label="${n}" aria-pressed="${d.color === k}"><i></i></button>`).join('')}</div></div>
      ${d.nuevo ? '' : `<div class="campo"><span class="et">Posición en la barra</span><div class="dos"><button type="button" class="boton" data-a="mover-bebida" data-n="-1">Antes</button><button type="button" class="boton" data-a="mover-bebida" data-n="1">Después</button></div></div>`}`,
    pie: `${d.nuevo ? '' : '<button class="boton peligro" data-a="borrar-bebida">Borrar</button>'}<button class="boton lleno" data-a="guardar-bebida">Guardar</button>` };
  },
  entrarGrupo(d) {
    return { titulo: d.crear ? 'Crear grupo' : 'Unirme a un grupo', cuerpo: `
      ${d.crear ? `<div class="campo"><label for="f-grupo">Nombre del grupo</label><input id="f-grupo" data-campo="nombre" value="${esc(d.nombre)}" maxlength="24" autocomplete="off" autocapitalize="sentences" placeholder="Los de siempre" enterkeyhint="done"></div>`
      : `<div class="campo"><label for="f-codigo">Código que te han pasado</label><input id="f-codigo" data-campo="codigo" value="${esc(d.codigo)}" maxlength="14" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="ABCDE-FGHJK" enterkeyhint="done"></div>`}
      <div class="campo"><label for="f-apodo">Tu apodo</label><input id="f-apodo" data-campo="apodo" value="${esc(d.apodo)}" maxlength="16" autocomplete="off" autocapitalize="words" placeholder="Como te conocen" enterkeyhint="done"></div>
      <div class="campo"><span class="et">Avisar al grupo cuando apunte algo</span><div class="segmentos" role="group" aria-label="Avisar al grupo"><button type="button" data-a="elige-avisa" data-v="1" aria-pressed="${d.avisa}">Sí</button><button type="button" data-a="elige-avisa" data-v="" aria-pressed="${!d.avisa}">No</button></div></div>
      <div class="campo"><span class="et">Enseñar al grupo qué bebo y cuánto gasto</span><div class="segmentos" role="group" aria-label="Enseñar qué bebo y cuánto gasto"><button type="button" data-a="elige-detalle" data-v="1" aria-pressed="${d.detalle}">Sí</button><button type="button" data-a="elige-detalle" data-v="" aria-pressed="${!d.detalle}">No</button></div></div>
      <p class="pie-nota">El grupo verá tu apodo y tus totales. Nunca los sitios ni con quién estabas.</p>`,
    pie: `<button class="boton lleno" data-a="entrar-grupo" ${d.espera ? 'disabled' : ''}>${d.espera ? 'Conectando…' : d.crear ? 'Crear' : 'Entrar'}</button>` };
  },
  persona(d) {
    const g = S.ajustes.grupo, ayer = F.sumarDias(S.hoy, -1), x = G.clasificar(S.ajustes.grupoDatos?.miembros || [], d.tipo, ayer).find((m) => m.id === d.id);
    if (!x) return { titulo: 'Grupo', cuerpo: '<p class="vacio">Ya no está en el grupo.</p>', pie: '' };
    const yo = x.id === g?.id, t = x.detalle, max = t?.bebidas[0]?.[1] || 1;
    const lista = t?.bebidas.map(([nombre, n]) => {
      const b = S.bebidas.find((y) => C.clave(y.nombre) === C.clave(nombre)) || { icono: 'cubata', color: 'ambar' };
      return `<li><span class="r-ico" style="--c:var(--${colorDe(b.color)})">${icono(b.icono)}</span><span class="r-nom">${esc(nombre)}</span><span class="r-val"><b>${n}</b></span><i style="width:${(n / max) * 100}%"></i></li>`;
    }).join('');
    return { titulo: `${esc(x.apodo)}${yo ? ' (tú)' : ''}`, cuerpo: `
      <div class="segmentos" role="group" aria-label="Periodo">${[['mes', mayus(F.mesAnio(ayer))], ['anio', F.temporada(S.hoy)]].map(([k, n]) => `<button data-a="persona-tipo" data-k="${k}" aria-pressed="${d.tipo === k}">${n}</button>`).join('')}</div>
      <div class="cifras persona"><div><b>${x.valor}</b><span>${x.valor === 1 ? 'bebida' : 'bebidas'}</span></div>${t ? `<div><b>${C.euros(t.gasto)}</b><span>${t.sinPrecio ? `gastado, ${t.sinPrecio} sin precio` : 'gastado'}</span></div>` : ''}</div>
      ${lista ? `<ol class="ranking">${lista}</ol>` : x.valor || !x.comparte ? `<p>${yo ? 'No enseñas al grupo qué bebes ni cuánto gastas. Puedes cambiarlo en Grupo, en «Qué ve el grupo de ti».' : `${esc(x.apodo)} no enseña qué bebe ni cuánto gasta. Para verlo, tiene que actualizar la app y activarlo en Grupo.`}</p>` : '<p>Nada apuntado.</p>'}
      <p class="pie-nota">${x.hasta ? `Datos hasta la noche del ${F.corto(x.hasta)}. ` : ''}Lo de esta noche entra a las 6:00.</p>`, pie: '' };
  },
  limites(d) {
    return { titulo: 'Tus límites', cuerpo: `<p>En número de bebidas. Déjalo vacío si no quieres límite. La barra te avisa al llegar al 75 %.</p>
      <div class="dos"><div class="campo"><label for="f-ls">Por semana</label><input id="f-ls" data-campo="semana" inputmode="numeric" value="${esc(d.semana)}" placeholder="Sin límite" autocomplete="off" enterkeyhint="done"></div>
      <div class="campo"><label for="f-lm">Por mes</label><input id="f-lm" data-campo="mes" inputmode="numeric" value="${esc(d.mes)}" placeholder="Sin límite" autocomplete="off" enterkeyhint="done"></div></div>`,
    pie: '<button class="boton lleno" data-a="guardar-limites">Guardar</button>' };
  },
  confirmar(d) {
    return { titulo: d.titulo, cuerpo: `<p>${d.texto}</p>`, pie: `<button class="boton" data-a="cerrar-hoja">Cancelar</button><button class="boton ${d.peligro ? 'peligro lleno' : 'lleno'}" data-a="confirmar">${d.si}</button>` };
  },
  importar(d) {
    const n = d.copia.registros.length, f = C.ordenar(d.copia.registros);
    return { titulo: 'Importar copia', cuerpo: `<p>La copia tiene <b>${plural(n, 'registro', 'registros')}</b>${n ? `, del ${F.cortoAnio(f[0].noche)} al ${F.cortoAnio(f.at(-1).noche)}` : ''}. Ahora mismo tienes ${S.registros.length} en el móvil.</p>
      <button class="opcion" data-a="importar-ya" data-modo="juntar"><b>Juntar</b><span>Añade lo que falte sin duplicar ni borrar nada.</span></button>
      <button class="opcion peligro" data-a="importar-ya" data-modo="sustituir"><b>Sustituir</b><span>Borra lo que hay en el móvil y deja solo la copia.</span></button>`, pie: '' };
  },
  instalar() {
    return { titulo: 'Instalarla en el móvil', cuerpo: esIOS || !/Android/.test(navigator.userAgent)
      ? `<ol class="pasos"><li>Abre esta página en <b>Safari</b>.</li><li>Toca <b>Compartir</b> ${icono('compartir', 'enlinea')}. Si no lo ves, está dentro del botón <b>···</b>.</li><li>Baja y elige <b>Añadir a pantalla de inicio</b>. Puede estar en «Ver más».</li><li>Si aparece <b>Abrir como app web</b>, déjalo activado y toca <b>Añadir</b>.</li><li>Cierra Safari y ábrela siempre desde el icono.</li></ol>`
      : '<ol class="pasos"><li>Abre esta página en <b>Chrome</b>.</li><li>Toca el menú <b>⋮</b>.</li><li>Elige <b>Añadir a pantalla de inicio</b> y luego <b>Instalar</b>.</li></ol>', pie: '' };
  },
};
let foco = null;
function abrirHoja(tipo, d = {}) {
  if (!S.hojas.length) foco = document.activeElement;
  S.hojas.push({ tipo, d }); cerrarAviso(); $('#logro').className = ''; pintarHoja(true);
}
function cerrarHoja(todas = false) {
  if (todas) S.hojas = []; else S.hojas.pop();
  if (S.hojas.length) return pintarHoja(true);
  $('#hojas').innerHTML = ''; $('#app').inert = false; document.documentElement.classList.remove('con-hoja');
  if (foco?.isConnected) foco.focus({ preventScroll: true });
}
function pintarHoja(nueva = false) {
  const h = S.hojas.at(-1), caja = $('#hojas'), y = nueva ? 0 : $('.h-cuerpo', caja)?.scrollTop || 0;
  const activo = nueva ? null : document.activeElement?.id;
  const { titulo, cuerpo, pie } = HOJAS[h.tipo](h.d);
  caja.innerHTML = `<div class="velo" data-a="cerrar-hoja"></div><div class="hoja${nueva ? ' entra' : ''}" role="dialog" aria-modal="true" aria-labelledby="h-tit" tabindex="-1">
    <div class="h-cab"><h2 id="h-tit">${titulo}</h2><button data-a="cerrar-hoja" aria-label="Cerrar">${icono('cerrar')}</button></div>
    <div class="h-cuerpo">${cuerpo}</div><div class="h-pie"><p class="error" role="alert">${esc(h.error || '')}</p>${pie ? `<div class="botones">${pie}</div>` : ''}</div></div>`;
  $('#app').inert = true; document.documentElement.classList.add('con-hoja');
  $('.h-cuerpo', caja).scrollTop = y;
  if (nueva) $('.hoja', caja).focus({ preventScroll: true });
  else if (activo) document.getElementById(activo)?.focus({ preventScroll: true });
}
const hoja = () => S.hojas.at(-1);
function fallo(txt, id) { hoja().error = txt; pintarHoja(); document.getElementById(id)?.focus(); }

function abrirRegistro(id) {
  const r = S.registros.find((x) => x.id === id);
  if (r) abrirHoja('registro', { ...r, gente: [...r.gente], precio: C.precioTxt(r.precio), genteNueva: '' });
}
function nuevoRegistro(noche) {
  const ctx = contexto(noche), b = activas()[0], a = F.ahora();
  if (!b) return avisar('Primero crea una bebida en Ajustes.');
  abrirHoja('registro', { nuevo: true, bebida: b.id, cantidad: 1, precio: C.precioTxt(precioDe(b, ctx.sitio)), precioAuto: true, sitio: ctx.sitio, gente: [...ctx.gente], genteNueva: '', noche, hora: noche === a.noche ? a.hora : deNoche(noche).at(-1)?.hora || '22:00' });
}
function sumarGente(d) {
  for (const t of String(d.genteNueva || '').split(',')) {
    const n = C.canonico(t, S.registros, 'gente');
    if (n && !d.gente.some((g) => C.clave(g) === C.clave(n))) d.gente.push(n);
  }
  d.genteNueva = '';
}
function precioAuto(d) { // si no has tocado el precio, sigue a la bebida y al sitio
  if (d.precioAuto) d.precio = C.precioTxt(precioDe(bebida(d.bebida), d.sitio));
}
async function guardarRegistro() {
  const d = hoja().d, p = C.leerPrecio(d.precio), a = F.ahora();
  if (!p.ok) return fallo('Ese precio no vale. Escríbelo así: 2,50', 'f-precio');
  if (!F.esFecha(d.noche) || d.noche < '2020-01-01') return fallo('Pon una fecha válida.', 'f-noche');
  if (!F.esHora(d.hora)) return fallo('Pon una hora válida.', 'f-hora');
  if (F.momento(d) > `${a.fecha}T${a.hora}`) return fallo('Esa fecha y hora aún no han llegado.', 'f-hora');
  sumarGente(d);
  const t = Date.now(), sitio = C.canonico(d.sitio, S.registros, 'sitio');
  const r = { id: d.nuevo ? uuid() : d.id, bebida: d.bebida, noche: d.noche, hora: d.hora, cantidad: d.cantidad, precio: p.valor, sitio, gente: d.gente, creado: d.nuevo ? t : d.creado, tocado: t };
  const cambios = { registros: [r], ajustes: {} };
  const b = bebida(r.bebida);
  // El precio se recuerda si es de lo último que has tomado de esa bebida; las invitaciones (0 €) no.
  if (p.valor > 0 && !S.registros.some((x) => x.id !== r.id && x.bebida === r.bebida && F.momento(x) > F.momento(r))) {
    cambios.bebidas = [{ ...b, precio: p.valor, precios: sitio ? { ...b.precios, [C.clave(sitio)]: p.valor } : { ...b.precios } }];
  }
  if (r.noche === S.hoy && (sitio || r.gente.length)) cambios.ajustes.contexto = { noche: S.hoy, sitio, gente: r.gente };
  const antes = [limiteDe('semana'), limiteDe('mes')];
  if (!(await guardar(cambios))) return;
  cerrarHoja(); pintar();
  avisar(d.nuevo ? `${esc(b.nombre)} en la cuenta` : 'Corregido', { detalle: avisoLimite(antes) });
  revisarLogros();
  if (d.nuevo && r.noche === S.hoy && minutosDesde(r) <= 30) avisarGrupo(r);
}
async function borrarRegistro() {
  const r = S.registros.find((x) => x.id === hoja().d.id);
  if (!(await guardar({ borrar: [r.id] }))) return;
  callarGrupo(r.id);
  cerrarHoja(); pintar(); revisarLogros();
  avisar(`${esc(bebida(r.bebida).nombre)}: borrada`, { acciones: [{ texto: 'Deshacer', fuerte: true, fn: async () => { if (await guardar({ registros: [r] })) { pintar(); revisarLogros(true); avisar('Recuperada'); } } }] });
}
async function guardarBebida() {
  const d = hoja().d, nombre = d.nombre.trim().replace(/\s+/g, ' '), p = C.leerPrecio(d.precio);
  if (!nombre) return fallo('Ponle un nombre.', 'f-nombre');
  if (!p.ok) return fallo('Ese precio no vale. Escríbelo así: 2,50', 'f-precio');
  const igual = S.bebidas.find((b) => b.id !== d.id && C.clave(b.nombre) === C.clave(nombre));
  if (igual && !igual.borrada) return fallo(`Ya tienes una bebida llamada ${igual.nombre}.`, 'f-nombre');
  // Crear una que habías borrado la recupera, con su historial.
  const base = d.nuevo ? igual || { id: uuid(), precios: {} } : bebida(d.id);
  const b = { ...base, nombre, icono: d.icono, color: d.color, precio: p.valor, precios: p.valor === base.precio ? base.precios : {}, borrada: false, orden: d.nuevo ? Math.max(-1, ...S.bebidas.map((x) => x.orden)) + 1 : base.orden };
  if (!(await guardar({ bebidas: [b] }))) return;
  cerrarHoja(); pintar(); avisar(d.nuevo ? `${esc(nombre)} ya está en la barra` : 'Guardado');
}
async function borrarBebida() {
  const b = bebida(hoja().d.id), n = S.registros.filter((r) => r.bebida === b.id).length;
  if (!(await guardar({ bebidas: [{ ...b, borrada: true }] }))) return;
  cerrarHoja(); pintar();
  avisar(`${esc(b.nombre)} fuera de la barra`, { detalle: n ? 'Lo que ya tenías apuntado se queda.' : '', acciones: [{ texto: 'Deshacer', fuerte: true, fn: async () => { if (await guardar({ bebidas: [b] })) { pintar(); avisar('Recuperada'); } } }] });
}
async function moverBebida(n) {
  const l = activas(), i = l.findIndex((b) => b.id === hoja().d.id), j = i + n;
  if (j < 0 || j >= l.length) return avisar(n < 0 ? 'Ya es la primera' : 'Ya es la última');
  [l[i], l[j]] = [l[j], l[i]];
  const resto = S.bebidas.filter((b) => b.borrada);
  if (await guardar({ bebidas: [...l, ...resto].map((b, k) => ({ ...b, orden: k })) })) { pintar(); avisar(`Ahora está en el puesto ${j + 1}`); }
}

// ---------- copia ----------
async function exportar() {
  const nombre = `la-penultima-${F.ahora().fecha}.json`;
  const archivo = new File([JSON.stringify(D.crearCopia(S))], nombre, { type: 'application/json' });
  let hecho = false;
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); hecho = true; } catch (e) { if (e.name === 'AbortError') return avisar('Copia cancelada'); }
  }
  if (!hecho) {
    const u = URL.createObjectURL(archivo), a = Object.assign(document.createElement('a'), { href: u, download: nombre });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  if (await guardar({ ajustes: { ultimaCopia: S.hoy, copiaPospuesta: null } })) { pintar(); avisar('Copia lista', { detalle: 'Guárdala fuera del móvil: iCloud, correo…' }); }
}
$('#archivo').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { abrirHoja('importar', { copia: D.leerCopia(await f.text()) }); } catch (err) { avisar(esc(err.message), { error: true }); }
});
async function importarYa(modo) {
  const { copia } = hoja().d, antes = S.registros.length;
  if (modo === 'sustituir' && !hoja().d.seguro && antes) {
    return abrirHoja('confirmar', { titulo: '¿Sustituir todo?', texto: `Se borran los ${antes} registros de este móvil y se queda solo la copia, con ${copia.registros.length}.`, si: 'Sustituir', peligro: true, fn: () => { hoja().d.seguro = true; importarYa('sustituir'); } });
  }
  try { await D.importar(copia, modo, S); await recargar(); } catch (e) { console.error(e); return avisar('No se ha podido importar. No se ha cambiado nada.', { error: true }); }
  cerrarHoja(true); pintar(); revisarLogros(true);
  avisar(modo === 'juntar' ? `${plural(S.registros.length - antes, 'registro añadido', 'registros añadidos')}` : `Copia restaurada: ${plural(S.registros.length, 'registro', 'registros')}`);
}
function borrarPruebas() {
  const p = pruebas();
  abrirHoja('confirmar', {
    titulo: '¿Borrar las pruebas?', peligro: true, si: `Borrar ${p.length}`,
    texto: `Se ${p.length === 1 ? 'borra 1 registro' : `borran ${p.length} registros`} de antes del 26 de diciembre de 2026 y no se puede deshacer. Lo apuntado desde esa noche, tus bebidas, precios y límites se quedan.`,
    fn: async () => {
      const ajustes = { instalada: S.hoy };
      if (S.ajustes.contexto?.noche < F.INICIO) ajustes.contexto = null;
      const usados = new Set(S.registros.filter((r) => r.noche >= F.INICIO).map((r) => C.clave(r.sitio)));
      const bebidas = S.bebidas.map((b) => ({ ...b, precios: Object.fromEntries(Object.entries(b.precios || {}).filter(([k]) => usados.has(k))) }));
      if (!(await guardar({ borrar: p.map((r) => r.id), ajustes, bebidas }))) return;
      pintar(); revisarLogros(true); avisar('Pruebas borradas');
    },
  });
}

// ---------- acciones ----------
const ACC = {
  ir: (e) => ir(e.k), 'ir-logros': () => { $('#logro').className = ''; cerrarHoja(true); ir('logros'); },
  aviso: (e) => { const a = accionesAviso[+e.i]; cerrarAviso(); a?.fn(); },
  apuntar: (e) => apuntar(e.id, e.noche || S.hoy),
  editar: (e) => abrirRegistro(e.id),
  'nuevo-registro': (e) => nuevoRegistro(e.noche),
  'hoja-dia': (e) => abrirHoja('dia', { noche: e.noche }),
  hoja: (e) => {
    if (e.hoja === 'contexto') { const c = contexto(S.hoy); return abrirHoja('contexto', { sitio: c.sitio, gente: [...c.gente], genteNueva: '' }); }
    if (e.hoja === 'limites') return abrirHoja('limites', { semana: S.ajustes.limiteSemana ?? '', mes: S.ajustes.limiteMes ?? '' });
    abrirHoja(e.hoja);
  },
  'cerrar-hoja': () => cerrarHoja(),
  confirmar: () => { const { fn } = hoja().d; cerrarHoja(); fn(); },
  mes: (e) => { S.mes = F.sumarMeses(S.mes, +e.n); pintar(); }, 'mes-hoy': () => { S.mes = null; pintar(); },
  tipo: (e) => { S.tipo = e.k; S.fecha = S.fecha > S.hoy ? S.hoy : S.fecha; pintar(); },
  periodo: (e) => { S.fecha = F.moverPeriodo(S.tipo, S.fecha, +e.n); pintar(); },
  'ver-mes': (e) => { S.tipo = 'mes'; S.fecha = e.f; pintar(); },
  orden: (e) => { S.orden = e.k; pintar(); },
  'chip-bebida': (e) => { const d = hoja().d; d.bebida = e.v; precioAuto(d); pintarHoja(); },
  'chip-sitio': (e) => { const d = hoja().d; d.sitio = C.clave(d.sitio) === C.clave(e.v) ? '' : e.v; precioAuto(d); pintarHoja(); },
  'chip-gente': (e) => { const d = hoja().d, k = C.clave(e.v); d.gente = d.gente.some((g) => C.clave(g) === k) ? d.gente.filter((g) => C.clave(g) !== k) : [...d.gente, e.v]; pintarHoja(); },
  'mas-gente': () => { sumarGente(hoja().d); pintarHoja(); $('#f-gente').focus(); },
  paso: (e) => { const d = hoja().d; d.cantidad = Math.min(99, Math.max(1, d.cantidad + +e.n)); pintarHoja(); },
  'guardar-registro': guardarRegistro, 'borrar-registro': borrarRegistro,
  'guardar-contexto': async () => {
    const d = hoja().d; sumarGente(d);
    if (await guardar({ ajustes: { contexto: { noche: S.hoy, sitio: C.canonico(d.sitio, S.registros, 'sitio'), gente: d.gente } } })) { cerrarHoja(); pintar(); }
  },
  'vaciar-contexto': async () => { if (await guardar({ ajustes: { contexto: { noche: S.hoy, sitio: '', gente: [] } } })) { cerrarHoja(); pintar(); } },
  'nueva-bebida': () => abrirHoja('bebida', { nuevo: true, nombre: '', icono: 'jarra', color: 'menta', precio: '' }),
  'editar-bebida': (e) => { const b = bebida(e.id); abrirHoja('bebida', { ...b, precio: C.precioTxt(b.precio) }); },
  'elige-icono': (e) => { hoja().d.icono = e.v; pintarHoja(); }, 'elige-color': (e) => { hoja().d.color = e.v; pintarHoja(); },
  'guardar-bebida': guardarBebida, 'borrar-bebida': borrarBebida, 'mover-bebida': (e) => moverBebida(+e.n),
  'guardar-limites': async () => {
    const d = hoja().d, lee = (v) => { const t = String(v).trim(); return t === '' ? null : /^\d{1,4}$/.test(t) && +t > 0 ? +t : NaN; };
    const s = lee(d.semana), m = lee(d.mes);
    if (Number.isNaN(s)) return fallo('El límite tiene que ser un número entero mayor que 0.', 'f-ls');
    if (Number.isNaN(m)) return fallo('El límite tiene que ser un número entero mayor que 0.', 'f-lm');
    if (await guardar({ ajustes: { limiteSemana: s, limiteMes: m } })) { cerrarHoja(); pintar(); avisar('Límites guardados'); }
  },
  'hoja-grupo': (e) => abrirHoja('entrarGrupo', { crear: !!e.crear, nombre: '', codigo: '', apodo: '', avisa: true, detalle: true }),
  'elige-avisa': (e) => { hoja().d.avisa = !!e.v; pintarHoja(); }, 'elige-detalle': (e) => { hoja().d.detalle = !!e.v; pintarHoja(); }, 'entrar-grupo': entrarGrupo,
  persona: (e) => abrirHoja('persona', { id: e.id, tipo: S.clase === 'anio' ? 'anio' : 'mes' }),
  'persona-tipo': (e) => { hoja().d.tipo = e.k; pintarHoja(); }, detalle: (e) => cambiarDetalle(!!e.k),
  clase: (e) => { S.clase = e.k; pintar(); }, recibe: (e) => cambiarRecibe(e.k), invitar,
  avisa: async (e) => { if (await guardar({ ajustes: { grupo: { ...S.ajustes.grupo, avisa: !!e.k } } })) pintar(); },
  'quitar-miembro': (e) => {
    const m = S.ajustes.grupoDatos.miembros.find((x) => x.id === e.id);
    abrirHoja('confirmar', { titulo: `¿Quitar a ${esc(m.apodo)}?`, texto: 'Desaparece del ranking. Sus registros siguen en su móvil. Si conserva el código, puede volver a entrar.', si: 'Quitar', peligro: true, fn: async () => {
      const g = S.ajustes.grupo;
      try { await G.api('DELETE', `/${g.codigo}/miembros/${m.id}`, null, g); await sincronizar(); avisar(`${esc(m.apodo)} ya no está en el grupo`); } catch (err) { avisar(esc(err.message), { error: true }); }
    } });
  },
  'salir-grupo': () => abrirHoja('confirmar', { titulo: '¿Salir del grupo?', texto: 'Se borran del servidor tu apodo y tus totales. Tus registros se quedan en este móvil.', si: 'Salir', peligro: true, fn: async () => {
    const g = S.ajustes.grupo;
    try { await G.api('DELETE', `/${g.codigo}/yo`, null, g); } catch (err) { if (err.estado !== 401) return avisar('No has salido del grupo', { detalle: err.message, error: true }); }
    await olvidarGrupo(); avisar('Has salido del grupo');
  } }),
  exportar, importar: () => $('#archivo').click(), 'importar-ya': (e) => importarYa(e.modo),
  'posponer-copia': async () => { if (await guardar({ ajustes: { copiaPospuesta: F.sumarDias(S.hoy, 3) } })) pintar(); },
  'borrar-pruebas': borrarPruebas,
  actualizar: () => { actualizando = true; S.swNuevo?.postMessage('actualizar'); },
  reintentar: () => location.reload(),
};
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (el && !el.disabled) ACC[el.dataset.a]?.(el.dataset);
});
document.addEventListener('input', (ev) => {
  const c = ev.target.dataset?.campo;
  if (!c || !hoja()) return;
  const d = hoja().d; d[c] = ev.target.value;
  if (hoja().error) { hoja().error = ''; $('#hojas .error').textContent = ''; }
  if (c === 'precio') d.precioAuto = false;
  if (c === 'noche' || c === 'hora') {
    const real = F.esFecha(d.noche) && F.esHora(d.hora) ? F.fechaReal(d.noche, d.hora) : null;
    $('#pista-hora').textContent = real && real !== d.noche ? `Fue ya de madrugada, el ${F.largo(real)}, y cuenta para la noche del ${F.largo(d.noche)}.` : '';
  }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && hoja()) cerrarHoja();
  if (ev.key === 'Enter' && ev.target.id === 'f-gente') { ev.preventDefault(); ACC['mas-gente'](); } else if (ev.key === 'Enter' && ev.target.dataset?.campo) ev.target.blur();
});
// Con el teclado abierto, la hoja ocupa solo lo que queda a la vista.
const vv = window.visualViewport;
if (vv) {
  const ajusta = () => { const s = document.documentElement.style; s.setProperty('--vh', `${vv.height}px`); s.setProperty('--vt', `${vv.offsetTop}px`); };
  vv.addEventListener('resize', ajusta); vv.addEventListener('scroll', ajusta); ajusta();
}

// ---------- arranque ----------
let actualizando = false;
async function serviceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  sw.addEventListener('controllerchange', () => { if (actualizando) location.reload(); else pideVersion(); });
  sw.addEventListener('message', (e) => { if (e.data?.version) { S.version = e.data.version; if (S.pestana === 'ajustes' && !hoja()) pintar(); } });
  const pideVersion = () => sw.controller?.postMessage('version');
  try {
    const reg = await sw.register('sw.js', { updateViaCache: 'none' });
    const lista = (w) => { if (w && sw.controller) { S.swNuevo = w; pintar(); } };
    if (reg.waiting) lista(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') lista(w); }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    pideVersion();
  } catch (e) { console.warn('Sin service worker', e); }
}
async function proteger() {
  if (!navigator.storage?.persist) { S.protegido = false; return; }
  try { S.protegido = (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch { S.protegido = false; }
  if (S.pestana === 'ajustes' && !hoja()) pintar();
}
function revisarNoche() {
  const n = F.ahora().noche;
  if (n !== S.hoy) { S.hoy = n; pintar(); sincronizar(); }
}
async function arrancar() {
  try { await recargar(); } catch (e) {
    console.error(e);
    $('#vista').innerHTML = `<div class="averia"><h1>No puedo abrir tu libreta</h1><p>No se ha borrado nada. Cierra la app del todo y vuelve a abrirla.</p><p class="pie-nota">${esc(e?.message)}</p><button class="boton lleno" data-a="reintentar">Reintentar</button></div>`;
    return;
  }
  if (!S.ajustes.instalada) await guardar({ ajustes: { instalada: S.hoy } });
  pintar();
  revisarLogros(true);
  serviceWorker(); proteger(); sincronizar();
  setInterval(revisarNoche, 30000);
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { if (relojSinc) sincronizar(); return; } // que no se quede sin enviar al bloquear el móvil
    revisarNoche();
    if (!hoja()) { try { await recargar(); if (!hoja()) pintar(); sincronizar(); } catch (e) { console.error(e); } }
  });
}
arrancar();
