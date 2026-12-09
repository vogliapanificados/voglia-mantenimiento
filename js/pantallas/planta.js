/**
 * Planta: el plano de la fábrica con las máquinas como puntos de color.
 *  - Solapas: Toda la planta · un sector por sala · Externas (lista, sin plano).
 *  - Tocar una sala en la vista general → zoom a ese sector (se ve solo esa sala).
 *  - Tocar un punto → ficha de la máquina.
 *  - Modo "Ubicar máquinas" (solo admin, dentro de un sector): arrastrar los
 *    puntos o elegir una máquina y tocar en el plano dónde está.
 * Las posiciones se guardan en % del plano completo (plano_x, plano_y).
 */
import { h, poner, vacio, aviso, avisoError, iconoEstado, ESTADOS, cargandoEncima } from '../ui.js';
import { cargar } from '../api.js';
import { es, recargarDatos, invalidarDatos } from '../estado.js';
import { ir } from '../app.js';
import { PLANO, recorteDeSector, salaDeSector, viewBoxVista } from '../datos/planos.js';
import { tarjetaMaquina } from './maquinas.js';
import { rutaMaquinaElectricista } from './electricista.js';
import { dibujoMaquina, normalizar } from '../datos/dibujos-maquinas.js';

const NS = 'http://www.w3.org/2000/svg';
const TODA = 'Toda la planta';
const EXTERNAS = 'Externas';
const CLAVE_VISTA = 'voglia_planta_vista';
const COLOR = {
  'Funcionando normalmente': '#16a34a', 'En falla': '#dc2626',
  'En reparación': '#eab308', 'En mantenimiento': '#2563eb'
};

let textoSvg = null; // el plano se descarga una sola vez

// ---------- Plano en pantalla completa ("⛶ Ver grande", 05/12/2026) ----------
// El plano ocupa toda la pantalla (en Android se pone horizontal solo; en iPhone
// se gira el celular). Queda guardado acá para que, si la pantalla se redibuja
// sola (datos nuevos por detrás), siga grande.
let planoGrande = false;
let redibujarPlanta = null; // dibujar() de la pantalla de Planta que está abierta

/** Sale de la pantalla completa del sistema y suelta la orientación. */
function soltarPantallaCompleta() {
  document.body.classList.remove('con-plano-grande');
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* nada */ }
  try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) { /* nada */ }
}

/** Cierra el plano grande (botón ✕, botón Atrás del celular o salida de pantalla completa). */
function cerrarGrande() {
  if (!planoGrande) return;
  planoGrande = false;
  soltarPantallaCompleta();
  if (redibujarPlanta) redibujarPlanta();
}

// Botón "Atrás" del celular con el plano grande: cierra el plano y no sale de Planta
window.addEventListener('popstate', () => {
  if (planoGrande && !(history.state && history.state.planoGrande)) cerrarGrande();
});
// Si se sale de la pantalla completa del sistema (gesto o Esc), se cierra el plano grande
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && planoGrande) volverDeGrande();
});
// Ir a otra pantalla (ej. tocar una máquina) cierra el plano grande
window.addEventListener('hashchange', () => {
  if (planoGrande) { planoGrande = false; soltarPantallaCompleta(); }
});

// Al girar el celular se vuelve a armar el plano grande con la forma nueva de la pantalla
let esperaGiro = null;
window.addEventListener('resize', () => {
  if (!planoGrande || !redibujarPlanta) return;
  clearTimeout(esperaGiro);
  esperaGiro = setTimeout(redibujarPlanta, 200);
});

/** Cierra el plano grande sacando la entrada que se agregó al historial. */
function volverDeGrande() {
  if (history.state && history.state.planoGrande) history.back(); // dispara popstate → cerrarGrande
  else cerrarGrande();
}

// ---------- Tocar una máquina del plano (09/12/2026) ----------
/**
 * Abre la ficha de la máquina (o "Cargar un trabajo" si es el electricista).
 * Pone "Cargando…" encima de todo al instante, así se ve que el toque se registró.
 * Desde el plano grande: primero se navega y después se sale de la pantalla
 * completa (antes se salía primero y a veces el plano se achicaba sin entrar).
 */
function abrirMaquina(id) {
  const ruta = es('electricista') ? rutaMaquinaElectricista(id) : 'maquina/' + id;
  cargandoEncima();
  const desdeGrande = planoGrande;
  planoGrande = false;
  document.body.classList.remove('con-plano-grande');
  // Desde el plano grande, la ficha reemplaza la entrada del plano grande en el
  // historial: así "Atrás" vuelve directo a Planta
  if (desdeGrande && history.state && history.state.planoGrande) location.replace('#/' + ruta);
  else ir(ruta);
  if (desdeGrande) setTimeout(soltarPantallaCompleta, 50);
}

/**
 * El toque se detecta al levantar el dedo, mirando qué máquina quedó debajo.
 * Así no se pierde si justo en ese momento el plano se vuelve a dibujar con datos
 * nuevos (antes el "click" a veces no llegaba y no pasaba nada).
 * Si el dedo se movió (mover o ampliar el plano) no cuenta como toque.
 */
const dedosAbajo = new Map(); // pointerId → { x, y }
let toqueValido = false;
let ignorarClickHasta = 0;    // el "click" que llega después del toque ya se atendió
window.addEventListener('pointerdown', (ev) => {
  dedosAbajo.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  toqueValido = dedosAbajo.size === 1;
}, true);
window.addEventListener('pointercancel', (ev) => { dedosAbajo.delete(ev.pointerId); toqueValido = false; }, true);
window.addEventListener('pointerup', (ev) => {
  const inicio = dedosAbajo.get(ev.pointerId);
  dedosAbajo.delete(ev.pointerId);
  if (!inicio || !toqueValido || dedosAbajo.size) return;
  toqueValido = false;
  if (Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) > 10) return;
  const el = document.elementFromPoint(ev.clientX, ev.clientY);
  const svg = el && el.closest ? el.closest('.plano-svg') : null;
  if (!svg || svg.classList.contains('ubicando')) return; // ubicando se maneja aparte
  const maquina = el.closest('[data-id]');
  if (!maquina) return;
  ignorarClickHasta = Date.now() + 800;
  abrirMaquina(maquina.getAttribute('data-id'));
}, true);

async function traerPlano() {
  if (!textoSvg) {
    const r = await fetch(PLANO.archivo);
    if (!r.ok) throw new Error('No se pudo cargar el plano.');
    textoSvg = await r.text();
  }
  return textoSvg;
}

/** Crea un elemento SVG con atributos. */
function s(tag, attrs, ...hijos) {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  });
  hijos.forEach(c => { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return el;
}

/** Rectángulo de una sala en unidades del dibujo. */
function rectSala(sala) {
  const z = recorteDeSector(sala);
  return z ? {
    x: z.x / 100 * PLANO.ancho, y: z.y / 100 * PLANO.alto,
    w: z.ancho / 100 * PLANO.ancho, h: z.alto / 100 * PLANO.alto
  } : null;
}

const enPlano = (m) => m.plano_x !== null && m.plano_x !== undefined && m.plano_y !== null && m.plano_y !== undefined;
const etiquetaCorta = (m) => m.tipo + ' ' + m.numero;

// Tamaños en unidades del plano (el plano completo mide PLANO.ancho × PLANO.alto)
const TAM_GENERAL = 30; // dibujito en "Toda la planta"
const TAM_SECTOR = 36;  // dibujito dentro de un sector
const LETRA = 13;       // letra de los nombres dentro de un sector

/** Las máquinas de una línea comparten el Modelo "Línea …" (ej. "Línea Ambro"). */
function claveLinea(m) {
  const mod = normalizar(m.modelo);
  return mod.startsWith('linea ') ? m.sector + '|' + mod : null;
}
/** "Línea ambro" → "Línea Ambro" */
function textoLinea(m) {
  return String(m.modelo).trim().replace(/^l[ií]nea\s+/i, '').replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/^/, 'Línea ');
}

/** Nombre en el plano: tipo + número, sin la marca ("Amasadora 1"). */
function nombreCorto(m) {
  return (m.tipo + ' ' + m.numero).trim();
}

/** Parte un nombre largo en dos renglones (el número queda con la última palabra). */
function partirNombre(texto, maximo) {
  if (texto.length <= maximo) return [texto];
  const palabras = texto.split(' ');
  let mejor = null;
  for (let i = 1; i < palabras.length; i++) {
    const a = palabras.slice(0, i).join(' '), b = palabras.slice(i).join(' ');
    const largo = Math.max(a.length, b.length);
    if (!mejor || largo < mejor.largo) mejor = { largo, lineas: [a, b] };
  }
  return mejor ? mejor.lineas : [texto];
}

/** Ancho aproximado de un texto (letra del sistema, seminegrita). */
function anchoTexto(texto, letra, negrita) {
  let ancho = 0;
  for (const c of texto) ancho += /[mwMW]/.test(c) ? 0.85 : /[ilIjtf1.,' ]/.test(c) ? 0.33 : /[A-Z0-9]/.test(c) ? 0.66 : 0.56;
  return ancho * letra * (negrita ? 1.06 : 1) + 4;
}

/**
 * Busca dónde poner el nombre de una máquina sin tapar nada. Para que se lea parejo:
 *  - en una columna (máquinas una debajo de la otra) el nombre va al costado que da
 *    hacia el centro de la sala, igual para todas;
 *  - en una fila, en una línea o sola, va abajo.
 * Si ese lugar está ocupado prueba los otros lados (y un poco más lejos). Si no hay
 * lugar libre, usa el que menos tapa. Siempre dentro de la sala.
 */
function mejorLugar(n, ancho, alto, ocupado, limite, iconos) {
  const sep = 3;
  const otros = iconos.filter(o => o.id !== n.m.id_maquina);
  const enColumna = !n.enLinea && otros.some(o => Math.abs((o.x1 + o.x2) / 2 - n.cx) < n.w * 0.6 && Math.abs((o.y1 + o.y2) / 2 - n.cy) < n.h * 2.2);
  const haciaElCentro = n.cx > limite.x + limite.w / 2 ? 'izquierda' : 'derecha';
  const orden = enColumna
    ? [haciaElCentro, haciaElCentro === 'izquierda' ? 'derecha' : 'izquierda', 'abajo', 'arriba']
    : ['abajo', 'arriba', 'derecha', 'izquierda'];
  const lugar = {
    abajo: (e) => ({ x: n.cx - ancho / 2, y: n.cy + n.h / 2 + sep + e }),
    arriba: (e) => ({ x: n.cx - ancho / 2, y: n.cy - n.h / 2 - sep - e - alto }),
    derecha: (e) => ({ x: n.cx + n.w / 2 + sep + e, y: n.cy - alto / 2 }),
    izquierda: (e) => ({ x: n.cx - n.w / 2 - sep - e - ancho, y: n.cy - alto / 2 })
  };
  let mejor = null;
  for (const extra of [0, LETRA * 0.9, LETRA * 1.8]) {
    for (const lado of orden) {
      const c = lugar[lado](extra);
      // Dentro de la sala
      const x = Math.min(Math.max(c.x, limite.x + 4), limite.x + limite.w - ancho - 4);
      const y = Math.min(Math.max(c.y, limite.y + 4), limite.y + limite.h - alto - 4);
      const caja = { x1: x, y1: y, x2: x + ancho, y2: y + alto };
      const tapa = ocupado.reduce((t, o) => t + Math.max(0, Math.min(o.x2, caja.x2) - Math.max(o.x1, caja.x1)) * Math.max(0, Math.min(o.y2, caja.y2) - Math.max(o.y1, caja.y1)), 0);
      if (tapa === 0) return caja;
      if (!mejor || tapa < mejor.tapa) mejor = { tapa, caja };
    }
  }
  return mejor.caja;
}

// ============================================================

export async function pantallaPlanta(cont) {
  const [datos, texto] = await Promise.all([recargarDatos(), traerPlano()]);
  const maquinas = datos.maquinas.filter(m => m.activa === 'SI');

  // Sectores de la planilla que tienen sala en el plano (en el orden de la planilla)
  const conSala = datos.sectores
    .map(sec => ({ sector: sec.sector, sala: salaDeSector(sec) }))
    .filter(x => x.sala);
  const verExternas = !es('mecanico') && datos.sectores.some(x => x.externa);
  const vistas = [TODA, ...conSala.map(x => x.sector), ...(verExternas ? [EXTERNAS] : [])];

  let vista = localStorage.getItem(CLAVE_VISTA);
  if (!vistas.includes(vista)) vista = TODA;
  let ubicando = false;
  let elegida = null; // id de la máquina elegida en modo ubicar
  let acercamiento = null; // zoom con los dedos dentro de un sector: { sala, z, cx, cy } (se mantiene al redibujar)

  const solapas = h('div', { class: 'filtros' });
  const caja = h('div');

  function cambiarVista(v) {
    vista = v;
    localStorage.setItem(CLAVE_VISTA, v);
    ubicando = false;
    elegida = null;
    acercamiento = null;
    dibujar();
  }

  function dibujar() {
    // Plano grande: tapa toda la pantalla (sin Externas ni "Lista", que no son plano)
    if (planoGrande && vista !== EXTERNAS) {
      ubicando = false;
      document.body.classList.add('con-plano-grande');
      const sector = vista === TODA ? null : conSala.find(x => x.sector === vista);
      poner(solapas);
      poner(caja, vistaPlano(sector));
      return;
    }
    if (planoGrande) cerrarGrande();
    poner(solapas, vistas.map(v => h('button', { class: 'filtro' + (v === vista ? ' elegido' : ''), onclick: () => cambiarVista(v) },
      v === EXTERNAS ? '🧰 ' + v : v)),
      h('button', { class: 'filtro', onclick: () => ir('maquinas') }, '📋 Lista'));

    if (vista === EXTERNAS) { poner(caja, vistaExternas()); return; }
    const sector = vista === TODA ? null : conSala.find(x => x.sector === vista);
    poner(caja, vistaPlano(sector));
  }

  // ---------- Externas: lista ----------
  function vistaExternas() {
    const lista = maquinas.filter(m => m.sector === EXTERNAS);
    return [
      h('p', { class: 'suave chico' }, 'Equipos que controla un service externo. No van en el plano.'),
      lista.length ? lista.map(tarjetaMaquina) : vacio('No hay equipos en Externas.')
    ];
  }

  // ---------- Plano general o de un sector ----------
  function vistaPlano(sector) {
    const sala = sector ? sector.sala : null;
    const delaVista = sector ? maquinas.filter(m => m.sector === sector.sector) : maquinas.filter(m => m.sector !== EXTERNAS);
    const ubicadas = delaVista.filter(enPlano);
    const sinUbicar = delaVista.filter(m => !enPlano(m));

    // SVG del plano
    const doc = new DOMParser().parseFromString(texto, 'image/svg+xml');
    const svg = document.importNode(doc.documentElement, true);
    svg.querySelectorAll('metadata, title').forEach(n => n.remove());
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    // Un sector se ve SOLO (pedido de Juan, 05/12/2026): el recorte es exactamente esa sala
    // (con un margen chico) y lo que sobra de pantalla queda en blanco; la planta entera
    // se ve únicamente en "Toda la planta".
    const vb = sala ? viewBoxVista(sala, 0) : [0, 0, PLANO.ancho, PLANO.alto];
    svg.setAttribute('viewBox', vb.join(' '));
    svg.setAttribute('class', 'plano-svg' + (ubicando ? ' ubicando' : ''));
    svg.setAttribute('aria-label', sala ? 'Plano del sector ' + sector.sector : 'Plano de la planta');

    // Sala elegida: tapar todo lo de afuera (las salas vecinas no se ven). El tapado va
    // mucho más allá del dibujo porque, si la pantalla es más ancha que la sala, el SVG
    // muestra también lo que queda a los costados del recorte.
    if (sala) {
      const r = rectSala(sala);
      const M = 10000;
      svg.appendChild(s('path', {
        d: `M${-M} ${-M}H${PLANO.ancho + M}V${PLANO.alto + M}H${-M}Z M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}Z`,
        'fill-rule': 'evenodd', class: 'fuera-de-sala', 'pointer-events': 'none'
      }));
    } else {
      // Vista general: tocar una sala hace zoom a ese sector
      conSala.forEach(x => {
        const r = rectSala(x.sala);
        svg.appendChild(s('rect', {
          x: r.x, y: r.y, width: r.w, height: r.h, fill: 'transparent', class: 'sala-tocable',
          onclick: () => cambiarVista(x.sector)
        }, s('title', null, 'Ver ' + x.sector)));
      });
    }

    // Máquinas: dibujito por tipo (color = estado), líneas como un bloque y nombres sin pisarse
    svg.appendChild(capaMaquinas(ubicadas, svg, sala));

    // Modo ubicar: tocar en el plano pone la máquina elegida ahí
    if (ubicando) {
      svg.addEventListener('click', (ev) => {
        if (!elegida) return aviso('Primero elegí una máquina de la lista de abajo.', '', 3);
        const p = puntoEnPlano(svg, ev.clientX, ev.clientY);
        if (!p) return;
        const m = maquinas.find(x => x.id_maquina === elegida);
        guardarPosicion(m, limitarASala(p, sala));
      });
    }

    // Resumen por estado
    const resumen = h('div', { class: 'leyenda' }, ESTADOS.map(e => {
      const n = delaVista.filter(m => m.estado === e).length;
      return (n || e !== 'En mantenimiento') ? h('span', null, iconoEstado(e) + ' ' + n + ' ' + (e === 'Funcionando normalmente' ? 'funcionando' : e.toLowerCase())) : null;
    }));

    if (planoGrande) return vistaGrande(svg, vb, sala, resumen);

    const conProblemas = delaVista.filter(m => m.estado !== 'Funcionando normalmente');
    const partes = [
      h('div', { class: 'plano-arriba' }, resumen,
        h('button', { class: 'btn-ver-grande', type: 'button', onclick: abrirGrande }, '⛶ Ver grande')),
      sala ? cajaConZoom(svg, vb, sala) : h('div', { class: 'plano-caja' }, svg),
      !sala && ubicadas.length < delaVista.length
        ? h('p', { class: 'suave chico' }, (delaVista.length - ubicadas.length) + ' máquina(s) todavía sin ubicar en el plano.' +
          (es('admin') ? ' Entrá a un sector y tocá "Ubicar máquinas".' : '')) : null,
      !sala ? h('p', { class: 'suave chico' }, 'Tocá un sector del plano para verlo más grande.') : null
    ];

    if (sala && es('admin')) partes.push(barraUbicar(sala, delaVista));

    if (sala) {
      partes.push(h('h2', null, sector.sector + ' (' + delaVista.length + ')'));
      partes.push(delaVista.length ? delaVista.map(tarjetaMaquina) : vacio('No hay máquinas en este sector.'));
      if (sinUbicar.length && !ubicando) partes.push(h('p', { class: 'suave chico' }, sinUbicar.length + ' sin ubicar en el plano.'));
    } else if (conProblemas.length) {
      partes.push(h('h2', null, 'Con problemas (' + conProblemas.length + ')'));
      partes.push(conProblemas.map(tarjetaMaquina));
    }
    return partes;
  }

  // ---------- Plano grande (pantalla completa) ----------
  async function abrirGrande() {
    planoGrande = true;
    acercamiento = null;
    history.pushState({ planoGrande: true }, '');
    dibujar();
    // Pantalla completa y horizontal (Android). En iPhone no existe: se gira el celular.
    try {
      const raiz = document.documentElement;
      if (raiz.requestFullscreen && !document.fullscreenElement) await raiz.requestFullscreen({ navigationUI: 'hide' });
    } catch (e) { /* no se pudo: sigue igual, tapando la app */ }
    try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (e) { /* iPhone o compu */ }
  }

  function vistaGrande(svg, vb, sala, resumen) {
    const pestañas = vistas.filter(v => v !== EXTERNAS).map(v =>
      h('button', { class: 'filtro' + (v === vista ? ' elegido' : ''), onclick: () => { vista = v; localStorage.setItem(CLAVE_VISTA, v); acercamiento = null; dibujar(); } }, v));
    const [plano, botones] = cajaConZoom(svg, vb, sala, true);
    return h('div', { class: 'plano-grande' },
      h('div', { class: 'plano-grande-barra' },
        h('button', { class: 'zoom-boton', type: 'button', 'aria-label': 'Cerrar el plano grande', onclick: volverDeGrande }, '✕'),
        h('div', { class: 'filtros' }, pestañas)),
      resumen,
      h('div', { class: 'plano-grande-cuerpo' }, plano, botones),
      h('p', { class: 'girar-celular' }, '🔄 Girá el celular para verlo más grande'));
  }

  // ---------- Ampliar y mover el plano de un sector ----------
  /**
   * El plano del sector se puede ampliar (hasta 5 veces) con dos dedos, con la rueda
   * del mouse o con los botones ＋ / －, y moverlo con un dedo cuando está ampliado.
   * Cambia el viewBox del SVG (todo sigue vectorial y nítido).
   */
  function cajaConZoom(svg, base, sala, grande) {
    if (!acercamiento || acercamiento.sala !== sala) {
      acercamiento = { sala, z: 1, cx: base[0] + base[2] / 2, cy: base[1] + base[3] / 2 };
    }
    const v = acercamiento;
    const MAX = 5;

    function aplicar() {
      v.z = Math.min(MAX, Math.max(1, v.z));
      const w = base[2] / v.z, al = base[3] / v.z;
      v.cx = Math.min(base[0] + base[2] - w / 2, Math.max(base[0] + w / 2, v.cx));
      v.cy = Math.min(base[1] + base[3] - al / 2, Math.max(base[1] + al / 2, v.cy));
      svg.setAttribute('viewBox', [v.cx - w / 2, v.cy - al / 2, w, al].map(n => Math.round(n * 10) / 10).join(' '));
      // Sin ampliar, deslizar el dedo mueve la página; ampliado, mueve el plano
      svg.style.touchAction = v.z > 1.01 ? 'none' : 'pan-x pan-y';
      botonMenos.disabled = v.z <= 1.01;
      botonMas.disabled = v.z >= MAX - 0.01;
    }
    // Píxeles de pantalla por unidad del plano, sin ampliar
    const escalaBase = () => {
      const r = svg.getBoundingClientRect();
      return Math.min(r.width / base[2], r.height / base[3]) || 1;
    };
    // Unidad del plano que está debajo de un punto de la pantalla
    const planoEn = (px, py) => {
      const r = svg.getBoundingClientRect(), e = escalaBase() * v.z;
      return { x: v.cx + (px - (r.left + r.width / 2)) / e, y: v.cy + (py - (r.top + r.height / 2)) / e };
    };
    // Amplía a `z` dejando quieto el punto del plano `p` que está en la pantalla en (px, py)
    const ampliarEn = (z, p, px, py) => {
      const r = svg.getBoundingClientRect();
      v.z = Math.min(MAX, Math.max(1, z));
      const e = escalaBase() * v.z;
      v.cx = p.x - (px - (r.left + r.width / 2)) / e;
      v.cy = p.y - (py - (r.top + r.height / 2)) / e;
      aplicar();
    };
    const ampliarCentro = (factor) => {
      const r = svg.getBoundingClientRect();
      const px = r.left + r.width / 2, py = r.top + r.height / 2;
      ampliarEn(v.z * factor, planoEn(px, py), px, py);
    };

    // Dedos / mouse
    const dedos = new Map();
    let inicio = null, movio = false;
    svg.addEventListener('pointerdown', (ev) => {
      // Ubicando, arrastrar una máquina la mueve (no el plano)
      if (ubicando && ev.target.closest && ev.target.closest('.punto')) return;
      dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      movio = false;
      const lista = [...dedos.values()];
      if (lista.length === 2) {
        const medio = { x: (lista[0].x + lista[1].x) / 2, y: (lista[0].y + lista[1].y) / 2 };
        inicio = { z: v.z, dist: Math.hypot(lista[0].x - lista[1].x, lista[0].y - lista[1].y) || 1, p: planoEn(medio.x, medio.y) };
      } else {
        inicio = { z: v.z, x: ev.clientX, y: ev.clientY, cx: v.cx, cy: v.cy };
      }
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!dedos.has(ev.pointerId)) return;
      dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const lista = [...dedos.values()];
      if (lista.length >= 2 && inicio && inicio.dist) {
        const medio = { x: (lista[0].x + lista[1].x) / 2, y: (lista[0].y + lista[1].y) / 2 };
        const dist = Math.hypot(lista[0].x - lista[1].x, lista[0].y - lista[1].y);
        ampliarEn(inicio.z * dist / inicio.dist, inicio.p, medio.x, medio.y);
        movio = true;
      } else if (lista.length === 1 && inicio && !inicio.dist && v.z > 1.01) {
        const dx = ev.clientX - inicio.x, dy = ev.clientY - inicio.y;
        if (!movio && Math.hypot(dx, dy) < 6) return;
        if (!movio && svg.setPointerCapture) { try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* nada */ } }
        movio = true;
        const e = escalaBase() * v.z;
        v.cx = inicio.cx - dx / e; v.cy = inicio.cy - dy / e;
        aplicar();
      }
    });
    const soltar = (ev) => {
      dedos.delete(ev.pointerId);
      // Si queda un dedo después de ampliar, sigue moviendo desde ahí
      const quedan = [...dedos.values()];
      inicio = quedan.length === 1 ? { z: v.z, x: quedan[0].x, y: quedan[0].y, cx: v.cx, cy: v.cy } : null;
    };
    svg.addEventListener('pointerup', soltar);
    svg.addEventListener('pointercancel', soltar);
    // Después de mover o ampliar, el toque no abre la máquina
    svg.addEventListener('click', (ev) => { if (movio) { ev.stopPropagation(); ev.preventDefault(); movio = false; } }, true);
    // Rueda del mouse (en la compu)
    svg.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      ampliarEn(v.z * (ev.deltaY < 0 ? 1.2 : 1 / 1.2), planoEn(ev.clientX, ev.clientY), ev.clientX, ev.clientY);
    }, { passive: false });

    const botonMas = h('button', { type: 'button', class: 'zoom-boton', 'aria-label': 'Ampliar', onclick: () => ampliarCentro(1.5) }, '＋');
    const botonMenos = h('button', { type: 'button', class: 'zoom-boton', 'aria-label': 'Achicar', onclick: () => ampliarCentro(1 / 1.5) }, '－');
    const botonVolver = h('button', { type: 'button', class: 'zoom-boton', 'aria-label': 'Ver la sala entera', onclick: () => { v.z = 1; aplicar(); } }, '⤢');
    aplicar();
    if (grande) {
      // Plano grande: los botones flotan sobre el plano
      return [h('div', { class: 'plano-caja zoom grande' }, svg), h('div', { class: 'zoom-botones flotantes' }, botonMenos, botonMas, botonVolver)];
    }
    return [
      h('div', { class: 'plano-caja zoom' }, svg),
      h('div', { class: 'zoom-barra' },
        h('span', { class: 'suave chico' }, '🔍 Ampliá con dos dedos y mové el plano con un dedo.'),
        h('div', { class: 'zoom-botones' }, botonMenos, botonMas, botonVolver))
    ];
  }

  // ---------- Máquinas sobre el plano ----------
  /**
   * Dibuja las máquinas ubicadas:
   *  - cada una con el dibujito de su tipo, pintado con el color de su estado;
   *  - las que forman una línea (mismo Modelo que empieza con "Línea", en el mismo
   *    sector, ej. GR + Mesa de corte + Retráctil = "Línea Ambro") como un solo
   *    bloque largo partido en tramos: cada tramo tiene su color y se toca aparte;
   *  - dentro de un sector, el nombre de cada máquina (sin la marca) en el lugar
   *    libre más cercano (abajo, a un costado o arriba), sin tapar otro nombre.
   * En "Toda la planta" van solo los dibujitos.
   */
  function capaMaquinas(ubicadas, svg, sala) {
    const tam = sala ? TAM_SECTOR : TAM_GENERAL; // lado del dibujito, en unidades del plano
    const capa = s('g', { class: 'puntos' });
    const ocupado = []; // rectángulos ya usados (dibujos, líneas, nombres): {x1,y1,x2,y2}
    const nombres = []; // { m, cx, cy, ancho del dibujo, alto, lineas }
    const iconos = [];  // dibujo de cada máquina: { id, x1, y1, x2, y2 }

    const pos = (m) => ({ x: m.plano_x / 100 * PLANO.ancho, y: m.plano_y / 100 * PLANO.alto });

    // Agrupa las líneas
    const lineas = new Map();
    const sueltas = [];
    ubicadas.forEach(m => {
      const clave = claveLinea(m);
      if (!clave) { sueltas.push(m); return; }
      if (!lineas.has(clave)) lineas.set(clave, []);
      lineas.get(clave).push(m);
    });
    lineas.forEach((grupo, clave) => {
      if (grupo.length < 2) { sueltas.push(...grupo); lineas.delete(clave); }
    });

    // Al tocar una máquina: ficha (o "Cargar un trabajo" si es el electricista); ubicando: elegirla
    const alTocar = (g, m) => {
      g.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (ubicando) { elegida = m.id_maquina; dibujar(); return; }
        if (Date.now() < ignorarClickHasta) return; // ya se abrió al levantar el dedo
        abrirMaquina(m.id_maquina); // mouse, teclado o si no llegó el toque
      });
      if (ubicando) habilitarArrastre(g, m, svg, sala);
    };

    // Aro que titila (en falla rápido, en reparación más lento) y marca de elegida
    const extras = (m, r) => [
      m.estado === 'En falla' || m.estado === 'En reparación'
        ? s('circle', { r: r * 1.15, fill: 'none', stroke: COLOR[m.estado], 'stroke-width': r * 0.22, class: m.estado === 'En falla' ? 'pulso pulso-rapido' : 'pulso' })
        : null,
      elegida === m.id_maquina ? s('circle', { r: r * 1.05, fill: 'none', stroke: '#111827', 'stroke-width': r * 0.14, 'stroke-dasharray': r * 0.3 }) : null
    ];

    // --- Líneas: un bloque largo con un tramo por máquina ---
    lineas.forEach((grupo) => {
      grupo.sort((a, b) => pos(a).x - pos(b).x);
      const xs = grupo.map(m => pos(m).x);
      const y = grupo.reduce((t, m) => t + pos(m).y, 0) / grupo.length;
      const alto = tam * 1.05;
      const x1 = xs[0] - tam * 0.75, x2 = xs[xs.length - 1] + tam * 0.75;
      // Fondo y borde del bloque
      capa.appendChild(s('rect', { x: x1 - 2, y: y - alto / 2 - 2, width: x2 - x1 + 4, height: alto + 4, rx: tam * 0.25, fill: '#334155' }));
      grupo.forEach((m, i) => {
        const p = pos(m);
        const desde = i === 0 ? x1 : (xs[i - 1] + xs[i]) / 2;
        const hasta = i === grupo.length - 1 ? x2 : (xs[i] + xs[i + 1]) / 2;
        const color = COLOR[m.estado] || '#9ca3af';
        // Cada tramo es su propio grupo (así se puede tocar y, ubicando, arrastrar)
        const g = s('g', { class: 'punto tramo' + (elegida === m.id_maquina ? ' elegido' : ''), 'data-id': m.id_maquina, transform: `translate(${p.x} ${y})` },
          s('rect', { x: desde - p.x + 1, y: -alto / 2, width: hasta - desde - 2, height: alto, rx: tam * 0.18, fill: color }),
          dibujoMaquina(m.tipo, color, tam * 0.8),
          ...extras(m, tam * 0.6),
          s('title', null, m.nombre + ' · ' + m.estado));
        alTocar(g, m);
        capa.appendChild(g);
        nombres.push({ m, cx: p.x, cy: y, w: hasta - desde, h: alto, enLinea: true });
        iconos.push({ id: m.id_maquina, x1: desde, y1: y - alto / 2, x2: hasta, y2: y + alto / 2 });
      });
      ocupado.push({ x1: x1 - 2, y1: y - alto / 2 - 2, x2: x2 + 2, y2: y + alto / 2 + 2 });
      // Título de la línea, arriba del bloque
      if (sala) {
        const tituloLinea = textoLinea(grupo[0]);
        const anchoT = anchoTexto(tituloLinea, LETRA * 1.05, true);
        const caja = { x1: (x1 + x2) / 2 - anchoT / 2, y1: y - alto / 2 - LETRA * 1.5, x2: (x1 + x2) / 2 + anchoT / 2, y2: y - alto / 2 - 3 };
        ocupado.push(caja);
        capa.appendChild(s('text', {
          x: (x1 + x2) / 2, y: caja.y2 - LETRA * 0.25, 'font-size': LETRA * 1.05, 'font-weight': 700, fill: '#334155',
          'text-anchor': 'middle', stroke: '#fff', 'stroke-width': LETRA * 0.3, 'paint-order': 'stroke', 'pointer-events': 'none'
        }, '🔗 ' + tituloLinea));
      }
    });

    // --- Máquinas sueltas ---
    sueltas.forEach(m => {
      const p = pos(m);
      const color = COLOR[m.estado] || '#9ca3af';
      const g = s('g', { class: 'punto' + (elegida === m.id_maquina ? ' elegido' : ''), 'data-id': m.id_maquina, transform: `translate(${p.x} ${p.y})` },
        s('circle', { r: tam * 0.95, fill: 'transparent' }), // zona de toque más grande
        dibujoMaquina(m.tipo, color, tam),
        ...extras(m, tam * 0.62),
        s('title', null, m.nombre + ' · ' + m.estado));
      alTocar(g, m);
      capa.appendChild(g);
      ocupado.push({ x1: p.x - tam / 2, y1: p.y - tam / 2, x2: p.x + tam / 2, y2: p.y + tam / 2 });
      nombres.push({ m, cx: p.x, cy: p.y, w: tam, h: tam });
      iconos.push({ id: m.id_maquina, x1: p.x - tam / 2, y1: p.y - tam / 2, x2: p.x + tam / 2, y2: p.y + tam / 2 });
    });

    // --- Nombres (solo dentro de un sector) ---
    if (sala) {
      const limite = rectSala(sala);
      // Primero los de las líneas (tienen menos lugar), después de arriba a abajo
      nombres.sort((a, b) => (b.enLinea ? 1 : 0) - (a.enLinea ? 1 : 0) || a.cy - b.cy || a.cx - b.cx);
      nombres.forEach(n => {
        const lineasTexto = partirNombre(nombreCorto(n.m), n.enLinea ? 10 : 12);
        const ancho = Math.max(...lineasTexto.map(l => anchoTexto(l, LETRA)));
        const alto = lineasTexto.length * LETRA * 1.15;
        const caja = mejorLugar(n, ancho, alto, ocupado, limite, iconos);
        ocupado.push(caja);
        const t = s('text', {
          'font-size': LETRA, 'font-weight': 600, fill: '#1f2937', 'text-anchor': 'middle',
          stroke: '#fff', 'stroke-width': LETRA * 0.3, 'paint-order': 'stroke', class: 'nombre-maquina',
          'data-id': ubicando ? null : n.m.id_maquina // tocar el nombre también abre la máquina
        });
        lineasTexto.forEach((l, i) => t.appendChild(s('tspan', { x: (caja.x1 + caja.x2) / 2, y: caja.y1 + LETRA * (0.9 + i * 1.15) }, l)));
        // Tocar el nombre también abre la máquina
        t.addEventListener('click', (ev) => { ev.stopPropagation(); capa.querySelector(`[data-id="${n.m.id_maquina}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: false })); });
        capa.appendChild(t);
      });
    }
    return capa;
  }

  // ---------- Modo ubicar (solo admin) ----------
  function barraUbicar(sala, delaVista) {
    if (!ubicando) {
      return h('button', { class: 'btn btn-secundario', onclick: () => { ubicando = true; elegida = null; dibujar(); } }, '📍 Ubicar máquinas');
    }
    const m = delaVista.find(x => x.id_maquina === elegida);
    return h('div', { class: 'tarjeta' },
      h('p', { class: 'negrita' }, '📍 Ubicar máquinas'),
      h('p', { class: 'suave chico' }, 'Elegí una máquina y tocá en el plano dónde está. También podés arrastrar los puntos. Se guarda solo.'),
      h('div', { class: 'filtros', style: { flexWrap: 'wrap' } }, delaVista.map(x =>
        h('button', { class: 'filtro' + (x.id_maquina === elegida ? ' elegido' : ''), onclick: () => { elegida = x.id_maquina; dibujar(); } },
          (enPlano(x) ? '✓ ' : '') + etiquetaCorta(x)))),
      delaVista.length ? null : h('p', { class: 'suave' }, 'No hay máquinas en este sector.'),
      m && enPlano(m) ? h('button', { class: 'btn btn-peligro', onclick: () => quitarDelPlano(m) }, 'Quitar ' + etiquetaCorta(m) + ' del plano') : null,
      h('button', { class: 'btn', onclick: () => { ubicando = false; elegida = null; dibujar(); } }, 'Listo'));
  }

  function habilitarArrastre(g, m, svg, sala) {
    let arrastrando = false, movio = false, ultimo = null;
    g.addEventListener('pointerdown', (ev) => {
      arrastrando = true; movio = false; elegida = m.id_maquina;
      g.setPointerCapture && g.setPointerCapture(ev.pointerId);
      ev.preventDefault();
    });
    g.addEventListener('pointermove', (ev) => {
      if (!arrastrando) return;
      const p = puntoEnPlano(svg, ev.clientX, ev.clientY);
      if (!p) return;
      ultimo = limitarASala(p, sala);
      movio = true;
      g.setAttribute('transform', `translate(${ultimo.x} ${ultimo.y})`);
    });
    const soltar = () => {
      if (!arrastrando) return;
      arrastrando = false;
      if (movio && ultimo) guardarPosicion(m, ultimo);
    };
    g.addEventListener('pointerup', soltar);
    g.addEventListener('pointercancel', soltar);
  }

  async function guardarPosicion(m, p) {
    const x = p.x / PLANO.ancho * 100, y = p.y / PLANO.alto * 100;
    try {
      const r = await cargar('ubicarMaquina', { id_maquina: m.id_maquina, x, y });
      m.plano_x = r.plano_x; m.plano_y = r.plano_y;
      invalidarDatos();
      elegida = m.id_maquina;
      dibujar();
    } catch (e) { avisoError(e); dibujar(); }
  }

  async function quitarDelPlano(m) {
    try {
      await cargar('ubicarMaquina', { id_maquina: m.id_maquina, quitar: true });
      m.plano_x = null; m.plano_y = null;
      invalidarDatos();
      dibujar();
    } catch (e) { avisoError(e); }
  }

  redibujarPlanta = () => { if (cont.isConnected) dibujar(); };
  dibujar();
  poner(cont, solapas, caja);
}

/** Pasa un toque en la pantalla a unidades del dibujo. */
function puntoEnPlano(svg, clientX, clientY) {
  if (!svg.getScreenCTM || !svg.createSVGPoint) return null;
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX; pt.y = clientY;
  const p = pt.matrixTransform(ctm.inverse());
  return { x: p.x, y: p.y };
}

/** Mantiene el punto dentro de la sala del sector (con un pequeño margen). */
function limitarASala(p, sala) {
  const r = rectSala(sala);
  if (!r) return p;
  const m = Math.min(r.w, r.h) * 0.04;
  return {
    x: Math.min(r.x + r.w - m, Math.max(r.x + m, p.x)),
    y: Math.min(r.y + r.h - m, Math.max(r.y + m, p.y))
  };
}
