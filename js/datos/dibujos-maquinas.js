/**
 * ============================================================
 *  Voglia Mantenimiento — dibujos-maquinas.js
 *  Dibujito de cada tipo de máquina para el plano (vista desde
 *  arriba, simple). El cuerpo se pinta con el color del estado
 *  (verde / rojo / amarillo / azul) y los detalles van en blanco.
 *
 *  Se elige por palabras del tipo (sin importar mayúsculas ni
 *  tildes): "Amasadora Nueva" usa el de amasadora, "Estiradora
 *  pizza" el de estiradora, etc. Un tipo que no está en la lista
 *  usa el dibujo general (cuadrado con engranaje).
 *
 *  Para sumar un dibujo: agregar una entrada a DIBUJOS con las
 *  palabras que lo identifican y la función que lo dibuja.
 *  Todos se dibujan en un cuadrado de 100 × 100 centrado en 0,0
 *  (de -50 a 50) y después se achican al tamaño del plano.
 * ============================================================
 */

const NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
  return e;
}

/** Saca tildes y pasa a minúsculas, para comparar tipos. */
export function normalizar(texto) {
  return String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

// Trazo blanco de los detalles
const B = { fill: 'none', stroke: '#fff', 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
const BF = { fill: '#fff' };

// Cada dibujo recibe el color del estado y devuelve la lista de formas.
const DIBUJOS = [
  { palabras: ['amasadora'], nombre: 'Amasadora (batea redonda con el gancho)', dibujo: (c) => [
    el('circle', { r: 46, fill: c }),
    el('circle', { r: 32, ...B }),
    el('path', { d: 'M 0 -4 C 14 -4 16 14 2 16 C -10 17 -12 4 -4 0', ...B })
  ] },
  { palabras: ['sobadora'], nombre: 'Sobadora (dos rodillos)', dibujo: (c) => [
    el('rect', { x: -48, y: -40, width: 96, height: 80, rx: 12, fill: c }),
    el('rect', { x: -36, y: -24, width: 72, height: 16, rx: 8, ...BF }),
    el('rect', { x: -36, y: 8, width: 72, height: 16, rx: 8, ...BF })
  ] },
  { palabras: ['estiradora'], nombre: 'Estiradora (rodillos y flecha)', dibujo: (c) => [
    el('rect', { x: -48, y: -40, width: 96, height: 80, rx: 12, fill: c }),
    el('rect', { x: -34, y: -26, width: 14, height: 52, rx: 7, ...BF }),
    el('rect', { x: -14, y: -26, width: 14, height: 52, rx: 7, ...BF }),
    el('path', { d: 'M 10 0 H 36 M 26 -10 L 36 0 L 26 10', ...B })
  ] },
  { palabras: ['divisora'], nombre: 'Divisora (cuadrado partido en 4)', dibujo: (c) => [
    el('rect', { x: -46, y: -46, width: 92, height: 92, rx: 10, fill: c }),
    el('path', { d: 'M 0 -32 V 32 M -32 0 H 32', ...B }),
    el('rect', { x: -32, y: -32, width: 64, height: 64, rx: 4, ...B })
  ] },
  { palabras: ['rebolladora', 'boleadora'], nombre: 'Rebolladora (cono con el bollo)', dibujo: (c) => [
    el('circle', { r: 46, fill: c }),
    el('circle', { r: 30, ...B }),
    el('circle', { r: 11, ...BF })
  ] },
  { palabras: ['mezclador', 'batidora'], nombre: 'Mezclador (olla con paletas)', dibujo: (c) => [
    el('circle', { r: 46, fill: c }),
    el('path', { d: 'M -26 -26 L 26 26 M 26 -26 L -26 26', ...B }),
    el('circle', { r: 8, ...BF })
  ] },
  { palabras: ['salsera'], nombre: 'Salsera (gota)', dibujo: (c) => [
    el('rect', { x: -46, y: -46, width: 92, height: 92, rx: 16, fill: c }),
    el('path', { d: 'M 0 -32 C 14 -12 24 0 24 12 A 24 24 0 0 1 -24 12 C -24 0 -14 -12 0 -32 Z', ...BF })
  ] },
  { palabras: ['aceitera'], nombre: 'Aceitera (botella)', dibujo: (c) => [
    el('rect', { x: -46, y: -46, width: 92, height: 92, rx: 16, fill: c }),
    el('path', { d: 'M -8 -34 H 8 V -20 L 20 -6 V 32 H -20 V -6 L -8 -20 Z', ...BF })
  ] },
  { palabras: ['elevador'], nombre: 'Elevador (flecha para arriba)', dibujo: (c) => [
    el('rect', { x: -34, y: -48, width: 68, height: 96, rx: 10, fill: c }),
    el('path', { d: 'M 0 32 V -30 M -16 -14 L 0 -30 L 16 -14', ...B })
  ] },
  { palabras: ['pebetera', 'armadora', 'formadora'], nombre: 'Pebetera (pebete alargado)', dibujo: (c) => [
    el('rect', { x: -48, y: -40, width: 96, height: 80, rx: 10, fill: c }),
    el('rect', { x: -32, y: -12, width: 64, height: 24, rx: 12, ...BF })
  ] },
  { palabras: ['trinchadora', 'trinchar'], nombre: 'Trinchadora (dientes)', dibujo: (c) => [
    el('rect', { x: -46, y: -40, width: 92, height: 80, rx: 10, fill: c }),
    el('path', { d: 'M -32 -12 L -21 12 L -10 -12 L 0 12 L 10 -12 L 21 12 L 32 -12', ...B })
  ] },
  { palabras: ['estibador', 'bandeja'], nombre: 'Estibador de bandejas (bandejas apiladas)', dibujo: (c) => [
    el('rect', { x: -46, y: -46, width: 92, height: 92, rx: 10, fill: c }),
    el('path', { d: 'M -30 -22 H 30 M -30 0 H 30 M -30 22 H 30', ...B })
  ] },
  { palabras: ['descansador'], nombre: 'Descansador (estantes)', dibujo: (c) => [
    el('rect', { x: -40, y: -48, width: 80, height: 96, rx: 10, fill: c }),
    el('path', { d: 'M -26 -26 H 26 M -26 -8 H 26 M -26 10 H 26 M -26 28 H 26', ...B })
  ] },
  { palabras: ['horno'], nombre: 'Horno (puerta con visor)', dibujo: (c) => [
    el('rect', { x: -46, y: -46, width: 92, height: 92, rx: 10, fill: c }),
    el('rect', { x: -28, y: -26, width: 56, height: 40, rx: 6, ...B }),
    el('path', { d: 'M -20 30 H 20', ...B })
  ] },
  { palabras: ['tobogan'], nombre: 'Tobogán (rampa)', dibujo: (c) => [
    el('rect', { x: -46, y: -46, width: 92, height: 92, rx: 16, fill: c }),
    el('path', { d: 'M -30 -26 C -10 -26 0 26 30 26', ...B })
  ] },
  { palabras: ['harinadora', 'tolva'], nombre: 'Harinadora (tolva)', dibujo: (c) => [
    el('rect', { x: -46, y: -46, width: 92, height: 92, rx: 16, fill: c }),
    el('path', { d: 'M -30 -26 H 30 L 8 14 V 30 H -8 V 14 Z', ...BF })
  ] },
  { palabras: ['camara', 'frio', 'heladera', 'freezer'], nombre: 'Cámara de frío (copo)', dibujo: (c) => [
    el('rect', { x: -46, y: -46, width: 92, height: 92, rx: 10, fill: c }),
    el('path', { d: 'M 0 -30 V 30 M -26 -15 L 26 15 M -26 15 L 26 -15', ...B })
  ] },
  { palabras: ['compresor'], nombre: 'Compresor (tanque)', dibujo: (c) => [
    el('rect', { x: -48, y: -30, width: 96, height: 60, rx: 30, fill: c }),
    el('circle', { r: 12, ...B })
  ] },
  { palabras: ['tablero'], nombre: 'Tablero eléctrico (rayo)', dibujo: (c) => [
    el('rect', { x: -40, y: -48, width: 80, height: 96, rx: 8, fill: c }),
    el('path', { d: 'M 8 -32 L -14 4 H 6 L -6 32 L 16 -6 H -4 Z', ...BF })
  ] },
  // Partes de una línea (se dibujan dentro del bloque de la línea)
  { palabras: ['gr', 'laminadora'], nombre: 'GR / laminadora (rodillos)', dibujo: (c) => [
    el('rect', { x: -48, y: -40, width: 96, height: 80, rx: 10, fill: c }),
    el('circle', { cx: -16, r: 13, ...B }), el('circle', { cx: 16, r: 13, ...B })
  ] },
  { palabras: ['corte', 'cortadora', 'guillotina'], nombre: 'Mesa de corte (cuchilla)', dibujo: (c) => [
    el('rect', { x: -48, y: -40, width: 96, height: 80, rx: 10, fill: c }),
    el('path', { d: 'M -24 -24 L 24 24 M -24 24 L -6 6', ...B })
  ] },
  { palabras: ['retractil', 'envolvedora', 'film'], nombre: 'Retráctil (film)', dibujo: (c) => [
    el('rect', { x: -48, y: -40, width: 96, height: 80, rx: 10, fill: c }),
    el('path', { d: 'M -30 -12 Q -15 -24 0 -12 T 30 -12 M -30 12 Q -15 0 0 12 T 30 12', ...B })
  ] }
];

const GENERAL = { nombre: 'Otra máquina (engranaje)', dibujo: (c) => [
  el('rect', { x: -46, y: -46, width: 92, height: 92, rx: 14, fill: c }),
  el('circle', { r: 18, ...B }),
  el('path', { d: 'M 0 -34 V -24 M 0 24 V 34 M -34 0 H -24 M 24 0 H 34 M -24 -24 L -17 -17 M 17 17 L 24 24 M -24 24 L -17 17 M 17 -17 L 24 -24', ...B })
] };

/** Busca el dibujo de un tipo de máquina (por palabras completas del tipo). */
export function dibujoDeTipo(tipo) {
  const palabras = normalizar(tipo).split(/[^a-z0-9]+/).filter(Boolean);
  const texto = palabras.join(' ');
  return DIBUJOS.find(d => d.palabras.some(p => p.includes(' ') ? texto.includes(p) : palabras.includes(p))) || GENERAL;
}

/**
 * Devuelve un <g> con el dibujito del tipo, de `tam` unidades de lado,
 * centrado en 0,0 y pintado con `color`.
 */
export function dibujoMaquina(tipo, color, tam) {
  const g = el('g', { class: 'dibujo', transform: `scale(${tam / 100})` });
  dibujoDeTipo(tipo).dibujo(color).forEach(f => g.appendChild(f));
  return g;
}

/** Lista de dibujos (para mostrarla o probarla). */
export const LISTA_DIBUJOS = [...DIBUJOS, GENERAL];
