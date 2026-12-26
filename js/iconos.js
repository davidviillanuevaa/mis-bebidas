// Tubos de neón: trazos de una sola línea sobre 64×64.
const T = {
  cana: 'M19 20l4 36h18l4-36M18 20c-3-7 5-12 10-8 3-6 12-5 13 1 6-1 8 5 5 7zM29 30v6M35 40v7',
  tercio: 'M28 6h8v13c0 6 7 8 7 16v19a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4V35c0-8 7-10 7-16zM28 12h8M21 38h22M21 49h22',
  vino: 'M21 6h22c3 15-2 27-11 27S18 21 21 6zM20 17h24M32 33v23M22 57h20',
  cubata: 'M17 16l4 42h22l4-42zM18 26h28M33 48L43 5h8M23 33l8-2 2 8-8 2zM26 46h8',
  chupito: 'M19 18l5 34h16l5-34zM21 30h22M25 46h14',
  bomba: 'M13 24l5 34h28l5-34zM15 34h9M41 34h8M25 30l3 18h9l3-18zM32 16V5M22 17l-5-9M42 17l5-9',
  jarra: 'M15 20v34a4 4 0 0 0 4 4h20a4 4 0 0 0 4-4V20M43 27h6a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5h-6M14 20c-3-8 6-12 10-8 4-6 13-4 14 1 6-1 8 5 5 7zM24 30v18M34 30v18',
  balon: 'M18 12h28c7 13 1 27-14 27S11 25 18 12zM15 22h34M32 39v17M22 57h20M38 26l5-19',
  coctel: 'M11 12h42L32 35zM19 21h26M32 35v21M21 57h22M36 26L49 6',
  flauta: 'M25 5h14c2 14 1 30-7 30S23 19 25 5zM25 15h14M32 35v21M23 57h18M30 21v2M34 25v2',
  lata: 'M20 13l3-6h18l3 6v38l-3 6H23l-3-6zM20 13h24M20 51h24M28 7h8M26 25l12 14M38 25L26 39',
  botella: 'M28 5h8v14c0 5 5 6 5 13v22a4 4 0 0 1-4 4H27a4 4 0 0 1-4-4V32c0-7 5-8 5-13zM23 36h18v12H23z',
  sidra: 'M18 12h28l-4 44H22zM20 40h24M44 4c-8 8-12 16-12 36',
  taza: 'M14 24h30v18a12 12 0 0 1-12 12h-6a12 12 0 0 1-12-12zM44 29h4a6 6 0 0 1 0 14h-4M23 16c-3-4 3-5 0-10M33 16c-3-4 3-5 0-10M12 59h34',
  plastico: 'M19 12l5 45h16l5-45M14 12h36M21 27h22M22 38h20',
  cigarro: 'M5 42h40v11H5zM17 42v11M52 42v11M59 42v11M51 33c0-8-9-6-9-15M59 33c0-13-9-11-9-21',
  // interfaz
  barra: 'M8 28h48M12 28v28M52 28v28M20 28l-2-18h12l-2 18M38 28V17c0-3 3-3 3-6V6h4v5c0 3 3 3 3 6v11',
  calendario: 'M10 14h44v42H10zM10 26h44M22 8v10M42 8v10M22 36h4M38 36h4M22 46h4',
  resumen: 'M10 54h44M16 54V36h8v18M30 54V22h8v32M44 54V10h8v44',
  logros: 'M20 8h24v16a12 12 0 0 1-24 0zM20 13h-9c0 9 3 14 10 15M44 13h9c0 9-3 14-10 15M32 36v12M22 56h20M25 56c0-5 3-8 7-8s7 3 7 8',
  ajustes: 'M8 18h26M46 18h10M8 46h10M30 46h26M40 12v12M24 40v12',
  sitio: 'M32 58S50 40 50 26a18 18 0 0 0-36 0c0 14 18 32 18 32zM32 20v12M26 26h12',
  gente: 'M24 28a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 54c0-11 7-17 16-17s16 6 16 17M42 11a9 9 0 0 1 0 16M46 38c6 2 10 8 10 16',
  grupo: 'M22 56V26h20v30M22 38H6v18h52V44H42M32 8l3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1z',
  mas: 'M32 12v40M12 32h40', izq: 'M40 12L20 32l20 20', der: 'M24 12l20 20-20 20', cerrar: 'M14 14l36 36M50 14L14 50',
  arriba: 'M12 40l20-20 20 20', abajo: 'M12 24l20 20 20-20',
  meses: 'M32 8v10M32 46v10M8 32h10M46 32h10M15 15l7 7M42 42l7 7M49 15l-7 7M22 42l-7 7',
  carta: 'M16 8h32v48H16zM24 20h16M24 30h16M24 40h10',
  casa: 'M10 30L32 10l22 20M16 26v30h32V26M27 56V40h10v16',
  compartir: 'M32 40V8M22 17L32 7l10 10M20 27h-6v30h36V27h-6',
};
export const ICONOS_BEBIDA = ['cana', 'tercio', 'vino', 'cubata', 'chupito', 'bomba', 'jarra', 'balon', 'coctel', 'flauta', 'lata', 'botella', 'sidra', 'taza', 'plastico', 'cigarro'];
export const NOMBRE_ICONO = { cana: 'Caña', tercio: 'Tercio', vino: 'Copa de vino', cubata: 'Vaso largo', chupito: 'Chupito', bomba: 'Bomba', jarra: 'Jarra', balon: 'Copa de balón', coctel: 'Cóctel', flauta: 'Copa de cava', lata: 'Lata', botella: 'Botella', sidra: 'Vaso de sidra', taza: 'Taza', plastico: 'Vaso de plástico', cigarro: 'Cigarro' };
export const COLORES = { ambar: 'Ámbar', lima: 'Lima', rosa: 'Rosa', cian: 'Cian', violeta: 'Violeta', naranja: 'Naranja', menta: 'Menta', crema: 'Crema' };
export const icono = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 64 64" aria-hidden="true"><path d="${T[n] || T.cubata}"/></svg>`;
export const colorDe = (c) => (COLORES[c] ? c : 'ambar');
