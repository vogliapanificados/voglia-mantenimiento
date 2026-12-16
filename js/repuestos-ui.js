/**
 * ============================================================
 *  Voglia Mantenimiento — repuestos-ui.js
 *  Piezas de pantalla que se repiten en reparaciones y trabajos:
 *   - formularioPedido: elegir repuestos del catálogo, materiales de la lista o agregar nuevos
 *   - editorUsados: cargar los repuestos y materiales usados (con sugerencias)
 *  Materiales (05/12/2026): electrodos, discos, grasa… Nunca quedan en la lista de
 *  repuestos de la máquina. Lo que se escribe a mano se marca 🔩 Repuesto o 🧰 Material.
 * ============================================================
 */
import { h, poner, aviso, confirmar } from './ui.js';

export const nombreConMedida = (r) => r.repuesto + (r.medida ? ' (' + r.medida + ')' : '');

export const MATERIAL = 'Material';
export const REPUESTO = 'Repuesto';
/** 🧰 delante de los materiales (para listas e historial). */
export const conClase = (r, texto) => (r && r.clase === MATERIAL ? '🧰 ' : '') + texto;
const nombreMaterial = (m) => m.material + (m.medida ? ' (' + m.medida + ')' : '');

/** Dos botones para elegir si lo escrito es un repuesto de la máquina o un material. */
function elegirClase(it, alCambiar, conRepuesto = true) {
  if (!conRepuesto) return null;
  const boton = (clase, texto) => h('button', {
    type: 'button', class: 'opcion' + (it.clase === clase ? ' elegida' : ''),
    onclick: () => { it.clase = clase; alCambiar(); }
  }, texto);
  return h('div', { class: 'opciones dos clase-item' }, boton(REPUESTO, '🔩 Repuesto'), boton(MATERIAL, '🧰 Material'));
}

const claveRep = (repuesto, medida) => (String(repuesto || '') + '|' + String(medida || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Busca en el stock el mismo repuesto (nombre y medida). */
function enStock(stock, repuesto, medida) {
  return (stock || []).find(x => claveRep(x.repuesto, x.medida) === claveRep(repuesto, medida)) || null;
}

const textoStock = (s) => '📦 hay ' + s.cantidad + (s.unidad && s.unidad !== 'u' ? ' ' + s.unidad : '');

/** Campo de texto que guarda lo que se escribe en obj[prop]. */
function campo(obj, prop, props = {}) {
  return h('input', Object.assign({ type: 'text', value: obj[prop] || '', oninput: (ev) => { obj[prop] = ev.target.value; } }, props));
}

/**
 * Formulario de pedido de repuestos y materiales.
 * catalogo: repuestos típicos de la máquina ([] si no hay máquina).
 * conMaquina: si hay máquina (los repuestos nuevos quedan en su lista).
 * materiales: lista general de materiales. soloMateriales: pedido suelto de materiales (sin máquina).
 * Devuelve { elementos, leer(), confirmarEnvio() } — confirmarEnvio() muestra el resumen
 * y devuelve los ítems si el usuario confirma (o null).
 */
export function formularioPedido({ catalogo = [], conMaquina = true, stock = [], materiales = [], soloMateriales = false }) {
  if (soloMateriales) catalogo = [];
  const elegidos = {};   // id_repuesto → ítem
  const nuevos = [];     // materiales de la lista y lo escrito a mano
  const cajaCatalogo = h('div');
  const cajaNuevos = h('div');
  const cajaMateriales = h('div');

  function dibujarCatalogo() {
    poner(cajaCatalogo, catalogo.map(r => {
      const it = elegidos[r.id_repuesto];
      return h('div', { class: 'item-repuesto' + (it ? ' elegido' : '') },
        h('label', { class: 'check', style: { margin: 0 } },
          h('input', { type: 'checkbox', checked: !!it, onchange: () => {
            if (elegidos[r.id_repuesto]) delete elegidos[r.id_repuesto];
            else elegidos[r.id_repuesto] = { id_repuesto: r.id_repuesto, repuesto: r.repuesto, medida: r.medida || '', cantidad: '1', detalle: '' };
            dibujarCatalogo();
          } }),
          h('span', { class: 'negrita' }, nombreConMedida(r)),
          enStock(stock, r.repuesto, r.medida) ? h('span', { class: 'etiqueta est-ok', style: { marginLeft: '6px' } }, textoStock(enStock(stock, r.repuesto, r.medida))) : null),
        it ? h('div', { class: 'campos' },
          campo(it, 'cantidad', { inputmode: 'decimal', placeholder: 'Cant.', 'aria-label': 'Cantidad' }),
          campo(it, 'medida', { placeholder: 'Medida / especificación', 'aria-label': 'Medida' }),
          campo(it, 'detalle', { class: 'ancho', placeholder: 'Detalle (marca, urgencia, dónde comprar…)', 'aria-label': 'Detalle' })) : null);
    }));
  }

  function dibujarNuevos() {
    poner(cajaNuevos, nuevos.map((it, i) => {
      const esMaterial = it.clase === MATERIAL;
      return h('div', { class: 'item-repuesto elegido' + (esMaterial ? ' material' : '') },
        h('div', { class: 'fila' },
          h('span', { class: 'negrita crece' }, it.id_material ? '🧰 ' + it.repuesto : esMaterial ? '🧰 Material' : '🔩 Repuesto'),
          h('button', { class: 'btn-link', style: { color: 'var(--rojo)' }, onclick: () => { nuevos.splice(i, 1); dibujarNuevos(); } }, 'Quitar')),
        // Lo escrito a mano: ¿repuesto de la máquina o material?
        it.id_material ? null : elegirClase(it, dibujarNuevos, !soloMateriales),
        h('div', { class: 'campos' },
          it.id_material ? null : campo(it, 'repuesto', { class: 'ancho', placeholder: esMaterial ? 'Nombre del material' : 'Nombre del repuesto', 'aria-label': esMaterial ? 'Material' : 'Repuesto' }),
          campo(it, 'cantidad', { inputmode: 'decimal', placeholder: 'Cant.', 'aria-label': 'Cantidad' }),
          campo(it, 'medida', { placeholder: 'Medida / especificación', 'aria-label': 'Medida' }),
          campo(it, 'detalle', { class: 'ancho', placeholder: 'Detalle (opcional)', 'aria-label': 'Detalle' })),
        // Decidido con Juan: todo repuesto pedido para una máquina queda en su lista; los materiales nunca
        esMaterial ? h('p', { class: 'suave chico' }, '🧰 Material: no queda asignado a la máquina.')
          : conMaquina ? h('p', { class: 'suave chico' }, '📌 Queda en los repuestos de esta máquina para la próxima vez.') : null);
    }));
  }

  // Materiales de la lista: tocar uno lo agrega al pedido
  function dibujarMateriales() {
    poner(cajaMateriales, materiales.length ? h('div', { class: 'filtros', style: { flexWrap: 'wrap' } }, materiales.map(m => {
      const s = enStock(stock, m.material, m.medida);
      return h('button', { type: 'button', class: 'filtro', onclick: () => {
        nuevos.push({ id_material: m.id_material, repuesto: m.material, medida: m.medida || '', cantidad: '1', detalle: '', clase: MATERIAL });
        dibujarNuevos();
      } }, '+ ' + nombreMaterial(m) + (s ? ' · ' + textoStock(s) : ''));
    })) : null);
  }

  const agregarNuevo = (clase) => {
    nuevos.push({ repuesto: '', cantidad: '1', medida: '', detalle: '', clase: soloMateriales ? MATERIAL : clase || REPUESTO });
    dibujarNuevos();
  };
  dibujarCatalogo();
  dibujarMateriales();
  if (!catalogo.length && !soloMateriales) agregarNuevo(); else dibujarNuevos();

  const leer = () => [...Object.values(elegidos).map(it => Object.assign({ clase: REPUESTO }, it)), ...nuevos.filter(n => n.repuesto.trim())].map(it => ({
    id_repuesto: it.id_repuesto, id_material: it.id_material, repuesto: it.repuesto.trim(), cantidad: String(it.cantidad || '1').trim() || '1',
    medida: (it.medida || '').trim(), detalle: (it.detalle || '').trim(), clase: soloMateriales ? MATERIAL : it.clase || REPUESTO
  }));

  async function confirmarEnvio() {
    const items = leer();
    if (!items.length) { aviso(soloMateriales ? 'Elegí o agregá al menos un material.' : 'Elegí o agregá al menos un repuesto o material.', 'error'); return null; }
    const ok = await confirmar({
      titulo: 'Enviar pedido',
      texto: h('ul', { class: 'lista' }, items.map(it => h('li', null, conClase(it, it.cantidad + ' × ' + nombreConMedida(it)) + (it.detalle ? ' — ' + it.detalle : '')))),
      si: 'Enviar a Juan'
    });
    return ok ? items : null;
  }

  return {
    elementos: [
      h('p', { class: 'suave' }, soloMateriales
        ? 'Elegí los materiales que hacen falta (electrodos, discos, grasa…). Le llega el pedido a Juan por Telegram.'
        : 'Elegí lo que necesitás. Le llega el pedido a Juan por Telegram para mandar a comprarlo.'),
      catalogo.length ? [h('h2', null, '🔩 Repuestos de la máquina'), cajaCatalogo] : null,
      materiales.length ? [h('h2', null, '🧰 Materiales'), h('p', { class: 'suave chico' }, 'Electrodos, discos, grasa… No quedan asignados a la máquina. Tocá uno para agregarlo:'), cajaMateriales] : null,
      h('h2', null, soloMateriales ? 'Lo que pedís' : 'Lo que pedís (además de lo tildado)'),
      cajaNuevos,
      soloMateriales
        ? h('button', { class: 'btn btn-secundario', onclick: () => agregarNuevo(MATERIAL) }, '+ Escribir un material que no está en la lista')
        : h('div', { class: 'fila-botones' },
          h('button', { class: 'btn btn-secundario', onclick: () => agregarNuevo(REPUESTO) }, '+ Escribir un repuesto'),
          h('button', { class: 'btn btn-secundario', onclick: () => agregarNuevo(MATERIAL) }, '+ Escribir un material'))
    ],
    leer,
    confirmarEnvio
  };
}

/**
 * Repuestos y materiales usados. fuentes: listas de repuestos para sugerir (pedidos, catálogo).
 * materiales: lista general de materiales. Devuelve { elementos, leer() }.
 * conParte (16/12/2026): cada repuesto lleva "¿De qué parte?" (opcional) para la lista de la máquina.
 */
export function editorUsados(fuentes = [], stock = [], materiales = [], { conParte = true } = {}) {
  const usados = [];
  const caja = h('div');

  // Sugerencias sin repetir
  const sugerencias = [];
  const vistos = new Set();
  fuentes.flat().forEach(r => {
    const texto = nombreConMedida(r);
    if (vistos.has(texto)) return;
    vistos.add(texto);
    sugerencias.push({ texto, cantidad: r.cantidad ? String(r.cantidad) : '1', clase: r.clase === MATERIAL ? MATERIAL : REPUESTO, parte: r.parte || '' });
  });

  function dibujar() {
    poner(caja, usados.length ? usados.map((it, i) => {
      const esMaterial = it.clase === MATERIAL;
      return h('div', { class: 'item-repuesto elegido' + (esMaterial ? ' material' : '') },
        h('div', { class: 'fila' },
          h('span', { class: 'negrita crece' }, (it.id_stock ? '📦 Del stock · ' : '') + (esMaterial ? '🧰 Material' : '🔩 Repuesto')),
          h('button', { class: 'btn-link', style: { color: 'var(--rojo)' }, onclick: () => { usados.splice(i, 1); dibujar(); } }, 'Quitar')),
        // Lo que viene del stock, de la lista de materiales o de una sugerencia ya sabe qué es
        it.fijo ? null : elegirClase(it, dibujar),
        h('div', { class: 'campos' },
          campo(it, 'repuesto', { class: 'ancho', placeholder: esMaterial ? 'Material' : 'Repuesto', 'aria-label': esMaterial ? 'Material' : 'Repuesto' }),
          campo(it, 'cantidad', { inputmode: 'decimal', placeholder: 'Cant.', 'aria-label': 'Cantidad' }),
          campo(it, 'detalle', { placeholder: 'Detalle (opcional)', 'aria-label': 'Detalle' })),
        // De qué parte de la máquina es (queda en la lista de repuestos de la máquina)
        conParte && !esMaterial ? h('div', { class: 'campos' },
          campo(it, 'parte', { class: 'ancho', placeholder: '📍 ¿De qué parte de la máquina? (opcional)', 'aria-label': 'Parte de la máquina', maxlength: 80 })) : null);
    }) : h('p', { class: 'suave' }, 'Todavía no agregaste repuestos ni materiales usados.'));
  }
  dibujar();
  const agregar = (repuesto = '', cantidad = '1', idStock = '', clase = REPUESTO, fijo = false, parte = '') => {
    // Si ya está cargado ese mismo del stock, no se repite
    if (idStock && usados.some(u => u.id_stock === idStock)) return;
    // Si el repuesto ya tiene parte en la máquina, se completa sola (se puede cambiar)
    if (!parte && clase !== MATERIAL) parte = (sugerencias.find(s => s.texto === repuesto) || {}).parte || '';
    usados.push({ repuesto, cantidad, detalle: '', id_stock: idStock, clase, fijo, parte });
    dibujar();
  };

  return {
    elementos: [
      h('h2', null, 'Repuestos y materiales usados'),
      (stock || []).length ? [
        h('p', { class: 'suave chico' }, 'Del stock (se descuenta solo):'),
        h('div', { class: 'filtros', style: { flexWrap: 'wrap' } }, stock.map(x =>
          h('button', { class: 'filtro', onclick: () => agregar(nombreConMedida(x), '1', x.id_stock, x.clase === MATERIAL ? MATERIAL : REPUESTO, true) },
            '+ ' + conClase(x, nombreConMedida(x)) + ' · ' + textoStock(x))))
      ] : null,
      sugerencias.length ? [
        h('p', { class: 'suave chico' }, 'Pueden ser distintos de los que pediste. Tocá uno para agregarlo:'),
        h('div', { class: 'filtros', style: { flexWrap: 'wrap' } }, sugerencias.map(s =>
          h('button', { class: 'filtro', onclick: () => agregar(s.texto, s.cantidad, '', s.clase, true, s.parte) }, '+ ' + conClase(s, s.texto))))
      ] : null,
      (materiales || []).length ? [
        h('p', { class: 'suave chico' }, '🧰 Materiales (no quedan en la máquina):'),
        h('div', { class: 'filtros', style: { flexWrap: 'wrap' } }, materiales.map(m =>
          h('button', { class: 'filtro', onclick: () => agregar(nombreMaterial(m), '1', '', MATERIAL, true) }, '+ ' + nombreMaterial(m))))
      ] : null,
      caja,
      h('button', { class: 'btn btn-secundario', onclick: () => agregar() }, '+ Escribir otro (repuesto o material)')
    ],
    leer: () => usados.filter(u => u.repuesto.trim()).map(u => ({
      repuesto: u.repuesto.trim(), cantidad: String(u.cantidad || '1').trim() || '1', detalle: (u.detalle || '').trim(),
      id_stock: u.id_stock || undefined, clase: u.clase === MATERIAL ? MATERIAL : REPUESTO,
      parte: conParte && u.clase !== MATERIAL ? (u.parte || '').trim() || undefined : undefined
    }))
  };
}
