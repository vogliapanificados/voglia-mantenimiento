/**
 * Sección Stock (09/12/2026): botón propio en el menú para todos los que ven stock
 * (Juan, Marcelo, el mecánico, el electricista y los empleados de mantenimiento).
 *  - Lista de repuestos y materiales con buscador y filtros (sin precios: el stock no los tiene).
 *  - Cada artículo: cuánto hay, sus movimientos (entradas, usos, retiros y ajustes, con quién),
 *    "Retirar del stock" (todos), "Avisar que falta" (todos) y, solo Juan: ingreso, ajuste y editar.
 *  - Conteo de inventario (Juan o Marcelo): se carga lo que hay de verdad y la app corrige.
 */
import { h, poner, vacio, dato, aviso, conBoton, abrirModal, fechaHora, normalizar } from '../ui.js';
import { llamar, cargar } from '../api.js';
import { es, invalidarDatos } from '../estado.js';
import { ir, ponerTitulo } from '../app.js';
import { editarStock } from './repuestos.js';

const nombre = (r) => r.repuesto + (r.medida ? ' (' + r.medida + ')' : '');
const unidad = (s) => (s.unidad && s.unidad !== 'u' ? ' ' + s.unidad : '');
const cant = (s) => s.cantidad + unidad(s);
const esMaterial = (r) => r && r.clase === 'Material';
const icono = (s) => (esMaterial(s) ? '🧰 ' : '🔩 ');
const claseCantidad = (s) => s.activo === 'NO' ? 'inactiva' : s.cantidad <= 0 ? 'prio-0' : s.bajo ? 'prio-1' : 'est-ok';

/** Qué fue cada movimiento, en palabras. */
function textoMovimiento(m) {
  const POR_ORIGEN = {
    retiro: '➖ Retiro', trabajo: '🛠️ Usado en un trabajo', falla: '🔧 Usado en una reparación',
    preventivo: '🔵 Usado en un preventivo', electrico: '⚡ Usado por el electricista',
    pedido: '🛒 Entró de un pedido', conteo: '🔢 Conteo de inventario'
  };
  if (POR_ORIGEN[m.origen]) return POR_ORIGEN[m.origen];
  return m.tipo === 'Ingreso' ? '➕ Ingreso' : m.tipo === 'Ajuste' ? '🔢 Ajuste' : '➖ Salida';
}

// ============================================================
//  Lista
// ============================================================

let filtro = 'todo';
let buscado = '';

export async function pantallaStock(cont) {
  const lista = await llamar('listarStock');
  const activos = lista.filter(s => s.activo !== 'NO');
  const caja = h('div');
  const filtros = h('div', { class: 'filtros' });
  const FILTROS = [['todo', 'Todo'], ['repuestos', '🔩 Repuestos'], ['materiales', '🧰 Materiales'], ['reponer', '⚠️ Para reponer']];

  function dibujar() {
    const t = normalizar(buscado.trim());
    const vis = activos.filter(s =>
      (filtro === 'todo' || (filtro === 'materiales' ? esMaterial(s) : filtro === 'repuestos' ? !esMaterial(s) : s.bajo || s.cantidad <= 0)) &&
      (!t || normalizar(nombre(s) + ' ' + (s.ubicacion || '')).includes(t)));
    poner(filtros, FILTROS.map(([v, txt]) => h('button', { class: 'filtro' + (filtro === v ? ' elegido' : ''), onclick: () => { filtro = v; dibujar(); } },
      txt + (v === 'reponer' ? ' (' + activos.filter(s => s.bajo || s.cantidad <= 0).length + ')' : ''))));
    poner(caja, vis.length ? vis.map(tarjeta)
      : vacio(!activos.length ? 'Todavía no hay nada en stock.' : filtro === 'reponer' ? '👌 No hay nada para reponer.' : 'No hay nada con ese nombre.'));
  }
  const tarjeta = (s) => h('button', { class: 'tarjeta tarjeta-tocable', onclick: () => ir('stock/' + s.id_stock) },
    h('div', { class: 'fila' }, h('span', { class: 'negrita crece' }, icono(s) + nombre(s)),
      h('span', { class: 'etiqueta ' + claseCantidad(s) }, s.cantidad <= 0 ? 'No hay' : 'Hay ' + cant(s))),
    h('div', { class: 'suave chico' }, [s.ubicacion ? '📍 ' + s.ubicacion : '', s.minimo ? 'Mínimo ' + s.minimo + unidad(s) : ''].filter(Boolean).join(' · ')));

  const buscador = h('input', { type: 'search', placeholder: '🔍 Buscar repuesto o material…', value: buscado, oninput: (ev) => { buscado = ev.target.value; dibujar(); } });
  dibujar();
  poner(cont,
    es('admin') ? h('button', { class: 'btn', onclick: () => editarStock(null, () => { invalidarDatos(); ir('stock'); }) }, '+ Agregar al stock') : null,
    es('admin', 'supervisor') ? h('button', { class: 'btn btn-secundario', onclick: () => ir('stock/conteo') }, '🔢 Conteo de inventario') : null,
    h('div', { class: 'buscador' }, buscador),
    filtros,
    h('p', { class: 'suave chico' }, 'Tocá un artículo para ver sus movimientos, retirar o avisar que falta.'),
    caja,
    es('admin') && lista.some(s => s.activo === 'NO')
      ? [h('h2', null, 'Dados de baja'), lista.filter(s => s.activo === 'NO').map(tarjeta)] : null);
}

// ============================================================
//  Un artículo: datos, acciones y movimientos
// ============================================================

export async function pantallaArticuloStock(cont, [id]) {
  const [lista, movs] = await Promise.all([llamar('listarStock'), llamar('movimientosStock', { id_stock: id })]);
  const s = lista.find(x => x.id_stock === id);
  if (!s) throw new Error('Ese artículo ya no está en stock.');
  ponerTitulo(nombre(s));
  const recargar = () => { invalidarDatos(); ir('stock/' + id); };
  const activo = s.activo !== 'NO';

  poner(cont,
    h('div', { class: 'tarjeta' },
      h('div', { class: 'fila' }, h('span', { class: 'negrita crece' }, icono(s) + nombre(s)),
        h('span', { class: 'etiqueta ' + claseCantidad(s) }, s.cantidad <= 0 ? 'No hay' : 'Hay ' + cant(s))),
      dato('Es', esMaterial(s) ? 'Material' : 'Repuesto'),
      s.minimo ? dato('Mínimo', s.minimo + unidad(s) + (s.bajo ? ' · ⚠️ hay que reponer' : '')) : null,
      dato('Ubicación', s.ubicacion || '')),
    activo ? [
      h('button', { class: 'btn', onclick: () => retirar(s, recargar) }, '➖ Retirar del stock'),
      h('button', { class: 'btn btn-secundario', onclick: () => avisarFalta(s) }, '⚠️ Avisar que falta')
    ] : null,
    es('admin') ? [
      activo ? h('button', { class: 'btn btn-secundario', onclick: () => moverAMano(s, 'Ingreso', recargar) }, '➕ Registrar ingreso') : null,
      activo ? h('button', { class: 'btn btn-secundario', onclick: () => moverAMano(s, 'Ajuste', recargar) }, '🔢 Ajustar (cantidad real)') : null,
      h('button', { class: 'btn btn-secundario', onclick: () => editarStock(s, recargar) }, '✏️ Editar')
    ] : null,
    h('h2', null, 'Movimientos'),
    movs.length ? h('div', { class: 'tarjeta' }, h('ul', { class: 'lista' }, movs.map(m => h('li', null,
      h('div', { class: 'fila' }, h('span', { class: 'crece' }, textoMovimiento(m)),
        h('b', null, (m.cantidad > 0 ? '+' : '') + m.cantidad + ' → ' + m.saldo)),
      h('div', { class: 'suave chico' }, fechaHora(m.fecha) + ' · ' + m.usuario + (m.nota ? ' · ' + m.nota : ''))))))
      : vacio('Todavía no tiene movimientos.'));
}

/** Retirar del stock (sin trabajo): cuánto y para qué. Funciona sin señal (cola). */
function retirar(s, alTerminar) {
  const n = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Ej: 2' });
  const motivo = h('input', { type: 'text', maxlength: 300, placeholder: 'Ej: para cortar un caño en el patio' });
  abrirModal(cerrar => [
    h('h2', null, '➖ Retirar · ' + nombre(s)),
    h('p', { class: 'suave' }, 'Hay ' + cant(s) + '. Usalo cuando sacás algo que no es para una reparación ni un trabajo cargado en la app.'),
    h('label', { class: 'campo' }, h('span', null, 'Cuánto sacás' + (unidad(s) ? ' (' + unidad(s).trim() + ')' : '')), n),
    h('label', { class: 'campo' }, h('span', null, '¿Para qué?'), motivo),
    h('button', {
      class: 'btn', onclick: (ev) => {
        const cantidad = Number(n.value.replace(',', '.'));
        if (!(cantidad > 0)) return aviso('Escribí cuánto sacás.', 'error');
        if (cantidad > s.cantidad) return aviso('Según la app hay ' + cant(s) + '. Si hay más, avisale a Juan para que corrija el stock.', 'error', 7);
        if (!motivo.value.trim()) return aviso('Contá para qué lo sacás.', 'error');
        return conBoton(ev.currentTarget, async () => {
          const r = await cargar('retirarStock', { id_stock: s.id_stock, cantidad: n.value, motivo: motivo.value.trim() });
          aviso(r.mensaje || 'Retiro anotado.', 'ok', 5);
          cerrar();
          alTerminar();
        });
      }
    }, 'Anotar retiro'),
    h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cancelar')
  ]);
}

/** "Se está acabando" / "No hay más" → Telegram a Juan (y notificación a Marcelo). */
function avisarFalta(s) {
  let nivel = s.cantidad <= 0 ? 'nada' : 'poco';
  const opciones = h('div', { class: 'opciones dos' });
  const dibujar = () => poner(opciones, [['poco', '🟠 Se está acabando'], ['nada', '🔴 No hay más']].map(([v, txt]) =>
    h('button', { type: 'button', class: 'opcion' + (nivel === v ? ' elegida' : ''), onclick: () => { nivel = v; dibujar(); } }, txt)));
  dibujar();
  const nota = h('input', { type: 'text', maxlength: 300, placeholder: 'Opcional. Ej: quedan 2, hacen falta para el lunes' });
  abrirModal(cerrar => [
    h('h2', null, '⚠️ Avisar que falta'),
    h('p', null, nombre(s)),
    opciones,
    h('label', { class: 'campo' }, h('span', null, 'Nota'), nota),
    h('button', {
      class: 'btn', onclick: (ev) => conBoton(ev.currentTarget, async () => {
        const r = await cargar('avisarFaltaStock', { id_stock: s.id_stock, nivel, nota: nota.value.trim() });
        aviso(r.mensaje || 'Listo, le avisamos a Juan.', 'ok', 5);
        cerrar();
      })
    }, 'Avisar a Juan'),
    h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cancelar')
  ]);
}

/** Ingreso o ajuste a mano (solo Juan). */
function moverAMano(s, tipo, alTerminar) {
  const n = h('input', { type: 'text', inputmode: 'decimal' });
  const nota = h('input', { type: 'text', maxlength: 300, placeholder: tipo === 'Ingreso' ? 'Ej: compra en mostrador' : 'Ej: estaba mal contado' });
  abrirModal(cerrar => [
    h('h2', null, (tipo === 'Ingreso' ? '➕ Ingreso · ' : '🔢 Ajuste · ') + nombre(s)),
    h('p', { class: 'suave' }, tipo === 'Ingreso' ? 'Cuánto entra (se suma a lo que hay: ' + cant(s) + ').' : 'Cuánto hay realmente. Hoy figura ' + cant(s) + '.'),
    h('label', { class: 'campo' }, h('span', null, tipo === 'Ingreso' ? 'Cantidad que entra' : 'Cantidad real'), n),
    h('label', { class: 'campo' }, h('span', null, 'Nota'), nota),
    h('button', {
      class: 'btn', onclick: (ev) => conBoton(ev.currentTarget, async () => {
        const r = await cargar('moverStock', { id_stock: s.id_stock, tipo, cantidad: n.value, nota: nota.value.trim() });
        aviso(r.mensaje, 'ok');
        cerrar();
        alTerminar();
      })
    }, 'Guardar'),
    h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cancelar')
  ]);
}

// ============================================================
//  Conteo de inventario (Juan o Marcelo)
// ============================================================

export async function pantallaConteoStock(cont) {
  const lista = (await llamar('listarStock', {}, { fresco: true })).filter(s => s.activo !== 'NO');
  const campos = new Map(); // id_stock → input
  const fila = (s) => {
    const input = h('input', { type: 'text', inputmode: 'decimal', placeholder: String(s.cantidad), class: 'conteo-cantidad', 'aria-label': 'Cantidad real de ' + nombre(s) });
    campos.set(s.id_stock, input);
    return h('div', { class: 'tarjeta fila' },
      h('div', { class: 'crece' },
        h('div', { class: 'negrita' }, icono(s) + nombre(s)),
        h('div', { class: 'suave chico' }, 'Figura ' + cant(s) + (s.ubicacion ? ' · 📍 ' + s.ubicacion : ''))),
      input);
  };
  const grupo = (titulo, items) => items.length ? [h('h2', null, titulo + ' (' + items.length + ')'), items.map(fila)] : null;

  async function guardar(boton) {
    const items = [];
    for (const s of lista) {
      const v = campos.get(s.id_stock).value.trim();
      if (v === '') continue;
      const n = Number(v.replace(',', '.'));
      if (!(n >= 0)) return aviso('Revisá la cantidad de ' + nombre(s) + '.', 'error');
      items.push({ id_stock: s.id_stock, cantidad: n });
    }
    if (!items.length) return aviso('No cargaste ninguna cantidad. Escribí lo que contaste en cada artículo.', 'error');
    await conBoton(boton, async () => {
      const r = await cargar('conteoStock', { items });
      aviso(r.mensaje, 'ok', 6);
      invalidarDatos();
      ir('stock');
    });
  }

  poner(cont,
    h('p', { class: 'suave' }, 'Recorré el depósito y escribí cuánto hay de verdad de cada artículo. Los que dejes vacíos no cambian. ' +
      'Si lo contado es distinto de lo que figura, la app corrige el stock y deja anotada la diferencia.'),
    lista.length ? [
      grupo('🔩 Repuestos', lista.filter(s => !esMaterial(s))),
      grupo('🧰 Materiales', lista.filter(esMaterial)),
      h('div', { class: 'separador' }),
      h('button', { class: 'btn', onclick: (ev) => guardar(ev.currentTarget) }, '💾 Guardar conteo')
    ] : vacio('Todavía no hay nada en stock para contar.'),
    h('button', { class: 'btn btn-secundario', onclick: () => ir('stock') }, 'Cancelar'));
}
