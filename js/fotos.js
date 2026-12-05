/**
 * ============================================================
 *  Voglia Mantenimiento — fotos.js
 *  - selectorFotos: botón para sacar o elegir hasta 3 fotos, que
 *    se achican en el celular (lado mayor 1024 px, JPEG ~70 KB) antes
 *    de mandarlas, para que suban rápido con poca señal.
 *  - galeriaFotos: miniaturas de fotos ya guardadas; se piden al
 *    backend (verFoto) solo cuando se muestran.
 * ============================================================
 */
import { h, poner, aviso, abrirModal } from './ui.js';
import { llamar } from './api.js';

// ~70 KB por foto (decidido con Juan el 05/12/2026: no llenar el Drive). Se ve bien una
// pieza rota, una cadena o un rodamiento. Las de la ficha de la máquina usan NITIDA.
const LADO_MAXIMO = 1024;
const CALIDAD = 0.55;

/** Fotos de la ficha de la máquina: más nítidas, para poder leer la chapa del motor. */
export const NITIDA = { lado: 2000, calidad: 0.85 };

/** Achica una imagen (File) y devuelve un data URL JPEG. */
async function achicar(archivo, { lado = LADO_MAXIMO, calidad = CALIDAD } = {}) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise((resolver, rechazar) => {
      const i = new Image();
      i.onload = () => resolver(i);
      i.onerror = () => rechazar(new Error('No se pudo leer la foto.'));
      i.src = url;
    });
    const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.naturalWidth * escala);
    lienzo.height = Math.round(img.naturalHeight * escala);
    lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL('image/jpeg', calidad);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Selector de fotos. Devuelve { elemento, fotos() } — fotos() da la lista de data URLs.
 * texto: lo que dice el botón.
 */
export function selectorFotos({ maximo = 3, texto = 'Fotos', nitidez = null } = {}) {
  const fotos = [];
  const miniaturas = h('div', { class: 'fotos' });
  const alElegir = async (ev) => {
    const archivos = Array.from(ev.target.files || []);
    ev.target.value = '';
    for (const a of archivos) {
      if (fotos.length >= maximo) { aviso('Máximo ' + maximo + ' fotos.', 'error'); break; }
      try { fotos.push(await achicar(a, nitidez || undefined)); } catch (e) { aviso(e.message, 'error'); }
    }
    dibujar();
  };
  // Dos entradas separadas: en Android, una sola entrada con "multiple" no ofrece la cámara.
  // - cámara: capture="environment" abre directo la cámara de atrás
  // - galería: permite elegir varias fotos guardadas
  const camara = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'oculto', onchange: alElegir });
  const galeria = h('input', { type: 'file', accept: 'image/*', multiple: maximo > 1, class: 'oculto', onchange: alElegir });
  const titulo = h('p', { class: 'suave chico' });
  const botones = h('div', { class: 'fila-botones' },
    h('button', { class: 'btn btn-secundario', type: 'button', onclick: () => camara.click() }, '📷 Sacar foto'),
    h('button', { class: 'btn btn-secundario', type: 'button', onclick: () => galeria.click() }, '🖼️ Galería'));

  function dibujar() {
    poner(miniaturas, fotos.map((f, i) => h('div', { class: 'foto' },
      h('img', { src: f, alt: 'Foto ' + (i + 1) }),
      h('button', { class: 'foto-quitar', type: 'button', 'aria-label': 'Quitar foto', onclick: () => { fotos.splice(i, 1); dibujar(); } }, '✕'))));
    const lleno = fotos.length >= maximo;
    botones.classList.toggle('oculto', lleno);
    titulo.classList.toggle('oculto', lleno);
    poner(titulo, fotos.length ? 'Agregar otra foto (' + fotos.length + '/' + maximo + ')' : texto);
  }
  dibujar();

  return { elemento: h('div', null, miniaturas, titulo, botones, camara, galeria), fotos: () => fotos.slice() };
}

// ---------- Fotos guardadas ----------

const cache = new Map(); // id → data URL (para no pedirla dos veces)

async function traerFoto(id) {
  if (!cache.has(id)) {
    cache.set(id, llamar('verFoto', { id }).then(r => 'data:' + r.mime + ';base64,' + r.base64)
      .catch(e => { cache.delete(id); throw e; }));
  }
  return cache.get(id);
}

/** Miniaturas de fotos guardadas (lista de IDs). Al tocar una, se ve grande. */
export function galeriaFotos(ids) {
  if (!ids || !ids.length) return null;
  return h('div', { class: 'fotos' }, ids.map(id => {
    const img = h('img', { alt: 'Foto', loading: 'lazy' });
    const caja = h('button', { class: 'foto cargando-foto', type: 'button', onclick: (ev) => { ev.stopPropagation(); verGrande(id); } }, img);
    traerFoto(id).then(src => { img.src = src; caja.classList.remove('cargando-foto'); })
      .catch(() => { poner(caja, h('span', { class: 'suave chico' }, 'Sin conexión')); });
    return caja;
  }));
}

/** Foto grande. Tocándola se amplía (para leer datos chicos, como la chapa del motor). */
function verGrande(id, titulo) {
  const img = h('img', { alt: titulo || 'Foto', class: 'foto-grande' });
  const marco = h('div', { class: 'marco-foto', onclick: () => marco.classList.toggle('ampliada') }, img);
  traerFoto(id).then(src => { img.src = src; }).catch(e => aviso(e.message, 'error'));
  abrirModal(cerrar => [
    titulo ? h('h3', null, titulo) : null,
    marco,
    h('p', { class: 'suave chico' }, '🔍 Tocá la foto para ampliarla o achicarla.'),
    h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cerrar')]);
}

/**
 * Fotos de la ficha de una máquina, cada una con su nombre (Máquina, Chapa del motor…).
 * fotos: [{ id_foto, tipo, nota, id }] · alBorrar(foto): solo para el admin.
 */
export function galeriaFotosMaquina(fotos, alBorrar) {
  if (!fotos || !fotos.length) return null;
  return h('div', { class: 'fotos fotos-maquina' }, fotos.map(f => {
    const nombre = f.tipo + (f.nota ? ' · ' + f.nota : '');
    const img = h('img', { alt: nombre, loading: 'lazy' });
    const caja = h('button', { class: 'foto cargando-foto', type: 'button', onclick: () => verGrande(f.id, nombre) }, img);
    traerFoto(f.id).then(src => { img.src = src; caja.classList.remove('cargando-foto'); })
      .catch(() => { poner(caja, h('span', { class: 'suave chico' }, 'Sin conexión')); });
    return h('figure', { class: 'foto-con-nombre' },
      caja,
      h('figcaption', null, nombre),
      alBorrar ? h('button', { class: 'btn-link chico', style: { color: 'var(--rojo)' }, type: 'button', onclick: () => alBorrar(f) }, 'Borrar') : null);
  }));
}
