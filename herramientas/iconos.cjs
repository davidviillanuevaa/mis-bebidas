// Genera los PNG del icono. Uso: node herramientas/iconos.cjs
const { chromium } = require('playwright');
const path = require('path');
const dibujo = (esc) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
<defs><radialGradient id="g" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="#233f35"/><stop offset=".55" stop-color="#10211b"/><stop offset="1" stop-color="#07100d"/></radialGradient>
<filter id="b1" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter><filter id="b2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
<pattern id="a" width="128" height="85.3" patternUnits="userSpaceOnUse"><path d="M0 1h128M0 43.6h128M1 0v43M65 43v43" stroke="#31503f" stroke-opacity=".55" stroke-width="2" fill="none"/></pattern>
<g id="c" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M176 196l22 212h116l22-212"/></g>
<g id="e" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M170 190c-34-46 22-100 66-62 26-44 92-28 88 14 44-8 54 34 22 50z"/></g>
<g id="p" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M232 262v44M278 306v46"/></g></defs>
<rect width="512" height="512" fill="url(#g)"/><rect width="512" height="512" fill="url(#a)"/>
<g transform="translate(256 262) scale(${esc}) translate(-256 -256)">
<g filter="url(#b1)" stroke-width="34" opacity=".85"><use href="#c" stroke="#ff9d1a"/><use href="#p" stroke="#ff9d1a"/><use href="#e" stroke="#ff8f5a"/></g>
<g filter="url(#b2)" stroke-width="26"><use href="#c" stroke="#ffab24"/><use href="#p" stroke="#ffab24"/><use href="#e" stroke="#ffd9a0"/></g>
<g stroke-width="19"><use href="#c" stroke="#ffd27d"/><use href="#p" stroke="#ffd27d"/><use href="#e" stroke="#fff0d4"/></g>
<g stroke-width="7"><use href="#c" stroke="#fff6e2"/><use href="#p" stroke="#fff6e2"/><use href="#e" stroke="#ffffff"/></g></g></svg>`;
(async () => {
  const b = await chromium.launch();
  for (const [n, t, e] of [['apple-180', 180, 1.08], ['icono-192', 192, 1.08], ['icono-512', 512, 1.08], ['icono-maskable-512', 512, .84]]) {
    const p = await b.newPage({ viewport: { width: t, height: t } });
    await p.setContent(`<style>*{margin:0}svg{display:block}</style>${dibujo(e)}`);
    await p.screenshot({ path: path.join(__dirname, '../icons', `${n}.png`) });
    await p.close();
  }
  await b.close();
})();
