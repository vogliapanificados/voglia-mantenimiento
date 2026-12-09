/**
 * Repuestos, costos y stock.
 *  - Más › Repuestos y stock (solo admin), con pestañas:
 *      Pedidos (cargar precio y proveedor; "entra a stock"; "no se compró")
 *      · Usados · Catálogo · Sugeridos  (el Stock tiene su sección propia: pantallas/stock.js)
 *  - Encargado principal (supervisor, 05/12/2026): ve las mismas pestañas sin precios ni costos
 *    (el backend no se los manda) y sin los botones de cambiar.
 */
import {
  h, poner, vacio, dato, aviso, conBoton, abrirModal, cargando, avisoError, fechaHora, pesos, normalizar, hoyISO
} from '../ui.js';
import { llamar, cargar } from '../api.js';
import { datosAlDia, invalidarDatos, soloMira } from '../estado.js';
import { ir } from '../app.js';

const nombre = (r) => r.repuesto + (r.medida ? ' (' + r.medida + ')' : '');
const cant = (s) => s.cantidad + (s.unidad && s.unidad !== 'u' ? ' ' + s.unidad : '');
// Con 🧰 delante si es un material (electrodos, discos, grasa…), 05/12/2026
const esMaterial = (r) => r && r.clase === 'Material';
const nombreC = (r) => (esMaterial(r) ? '🧰 ' : '') + nombre(r);

// ============================================================
//  Más › Repuestos y stock (admin)
// ============================================================

const PESTANAS = [
  // El stock pasó a su propia sección del menú (09/12/2026)
  { clave: 'pedidos', texto: '🛒 Pedidos' }, { clave: 'usados', texto: '🔧 Usados' },
  { clave: 'catalogo', texto: '📚 Catálogo' }, { clave: 'sugeridos', texto: '💡 Sugeridos' }
];

export async function pantallaRepuestos(cont, [pedida]) {
  const clave = PESTANAS.some(p => p.clave === pedida) ? pedida : 'pedidos';
  const cuerpo = h('div');
  const FN = { pedidos: vistaPedidos, usados: vistaUsados, catalogo: vistaCatalogo, sugeridos: vistaSugeridos };
  await FN[clave](cuerpo);
  poner(cont,
    h('div', { class: 'pestanas pestanas-scroll' }, PESTANAS.map(p =>
      h('button', { class: 'pestana' + (p.clave === clave ? ' elegida' : ''), onclick: () => ir('admin/repuestos/' + p.clave) }, p.texto))),
    cuerpo);
}

// ---------- Pedidos: precio y proveedor ----------

let filtroPedidos = 'sin_precio';

async function vistaPedidos(cont) {
  const mira = soloMira();
  if (mira) filtroPedidos = 'todos'; // "sin precio" es tarea de Juan
  const [r, datos, proveedores] = await Promise.all([
    llamar('listarPedidosAdmin', { filtro: filtroPedidos }), datosAlDia(), llamar('listarProveedores')
  ]);
  const recargar = () => ir('admin/repuestos/pedidos');
  poner(cont,
    mira ? null : h('div', { class: 'filtros' },
      [['sin_precio', 'Sin precio'], ['todos', 'Todos']].map(([v, t]) =>
        h('button', { class: 'filtro' + (filtroPedidos === v ? ' elegido' : ''), onclick: () => { filtroPedidos = v; recargar(); } }, t))),
    filtroPedidos === 'todos' && !mira ? h('div', { class: 'tarjeta' }, dato('Total gastado en repuestos y materiales', pesos(r.total))) : null,
    r.pedidos.length ? r.pedidos.map(p => h('div', { class: 'tarjeta' },
      h('div', { class: 'fila' }, h('span', { class: 'negrita crece' }, '🛒 ' + p.maquina), p.total ? h('b', null, pesos(p.total)) : null),
      h('div', { class: 'suave chico' }, p.pedido_por + ' · ' + fechaHora(p.fecha) + ' · ' + p.id_pedido),
      h('ul', { class: 'lista' }, p.items.map(it => h('li', { class: 'fila' },
        h('div', { class: 'crece' },
          h('div', null, (it.clase === 'Material' ? '🧰 ' : '') + it.cantidad + ' × ' + nombre(it) + (it.detalle ? ' — ' + it.detalle : '')),
          h('div', { class: 'suave chico' },
            it.compra === 'Comprado' ? '✅ ' + (mira ? 'Comprado' : pesos(it.costo_total)) + (it.proveedor ? ' · ' + it.proveedor : '') + (it.id_stock ? ' · 📦 entró al stock' : '')
              : it.compra === 'No se compró' ? '✖️ No se compró' : mira ? '⏳ Pendiente de compra' : '⏳ Sin precio')),
        mira ? null : h('button', { class: 'btn-link', onclick: () => cargarPrecio(it, datos.stock, proveedores, recargar) }, it.compra ? 'Cambiar' : 'Cargar precio'))))))
      : vacio(filtroPedidos === 'sin_precio' ? '👌 No hay pedidos sin precio.' : 'Todavía no hay pedidos.'));
}

function cargarPrecio(it, stock, proveedores, alCambiar) {
  let compra = it.compra || 'Comprado';
  const precio = h('input', { type: 'text', inputmode: 'numeric', placeholder: '$ por unidad',
    value: it.precio_unitario !== null && it.precio_unitario !== undefined ? Number(it.precio_unitario).toLocaleString('es-AR') : '' });
  const proveedor = h('select', null, h('option', { value: '' }, 'Sin proveedor'),
    proveedores.filter(p => p.activo === 'SI').map(p => h('option', { value: p.id_proveedor, selected: p.id_proveedor === it.id_proveedor }, p.nombre)));
  // Entra a stock: se propone el mismo repuesto si ya está en stock
  const igual = stock.find(s => normalizar(nombre(s)) === normalizar(nombre(it)));
  const entra = h('select', { disabled: !!it.id_stock },
    h('option', { value: '' }, it.id_stock ? 'Ya entró al stock' : 'No entra a stock'),
    stock.map(s => h('option', { value: s.id_stock, selected: !it.id_stock && igual && igual.id_stock === s.id_stock }, 'Sumar a: ' + nombre(s) + ' (hay ' + cant(s) + ')')),
    igual ? null : h('option', { value: 'nuevo' }, '+ Agregar "' + nombre(it) + '" al stock'));
  const cajaComprado = h('div');
  const opciones = h('div', { class: 'opciones dos' });
  const dibujar = () => {
    poner(opciones, ['Comprado', 'No se compró'].map(c =>
      h('button', { class: 'opcion' + (c === compra ? ' elegida' : ''), type: 'button', onclick: () => { compra = c; dibujar(); } }, c === 'Comprado' ? '✅ Se compró' : '✖️ No se compró')));
    cajaComprado.classList.toggle('oculto', compra !== 'Comprado');
  };
  poner(cajaComprado,
    h('label', { class: 'campo' }, h('span', null, 'Precio por unidad ($)'), precio),
    h('p', { class: 'suave chico', style: { marginTop: '-8px' } }, 'Se multiplica por la cantidad pedida (' + it.cantidad + ').'),
    h('label', { class: 'campo' }, h('span', null, 'Proveedor'), proveedor),
    h('label', { class: 'campo' }, h('span', null, '¿Entra a stock?'), entra));
  dibujar();

  abrirModal(cerrar => [
    h('h2', null, it.cantidad + ' × ' + nombre(it)),
    opciones,
    cajaComprado,
    h('button', {
      class: 'btn', onclick: (ev) => conBoton(ev.currentTarget, async () => {
        const r = await cargar('cargarPrecioPedido', {
          id_item: it.id_item, compra, precio_unitario: precio.value, id_proveedor: proveedor.value, entra_stock: entra.value || undefined
        });
        aviso(r.mensaje, 'ok', 5);
        invalidarDatos();
        cerrar();
        alCambiar();
      })
    }, 'Guardar'),
    h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cancelar')
  ]);
}

/** Alta o edición de un repuesto o material en stock. prellenado: { repuesto, medida, minimo, clase } (desde Catálogo o Sugeridos). */
export function editarStock(s, alCambiar, prellenado) {
  const base = s || prellenado || {};
  let clase = esMaterial(base) ? 'Material' : 'Repuesto';
  const cajaClase = h('div', { class: 'opciones dos' });
  const dibujarClase = () => poner(cajaClase, [['Repuesto', '🔩 Repuesto'], ['Material', '🧰 Material']].map(([v, txt]) =>
    h('button', { type: 'button', class: 'opcion' + (clase === v ? ' elegida' : ''), onclick: () => { clase = v; dibujarClase(); } }, txt)));
  dibujarClase();
  const campo = (valor, props) => h('input', Object.assign({ type: 'text', value: valor === undefined || valor === null ? '' : String(valor) }, props));
  const repuesto = campo(base.repuesto, { maxlength: 120, placeholder: 'Ej: Rodamiento' });
  const medida = campo(base.medida, { maxlength: 120, placeholder: 'Ej: 6204' });
  const unidad = campo(base.unidad || 'u', { maxlength: 20, placeholder: 'u, kg, m, l…' });
  const minimo = campo(base.minimo === undefined ? 0 : base.minimo, { inputmode: 'decimal' });
  const ubicacion = campo(base.ubicacion, { maxlength: 120, placeholder: 'Ej: Estante A' });
  const inicial = s ? null : campo('', { inputmode: 'decimal', placeholder: '0' });
  abrirModal(cerrar => [
    h('h2', null, s ? 'Editar en stock' : 'Agregar al stock'),
    cajaClase,
    h('label', { class: 'campo' }, h('span', null, 'Nombre'), repuesto),
    h('div', { class: 'opciones dos' },
      h('label', { class: 'campo' }, h('span', null, 'Medida'), medida),
      h('label', { class: 'campo' }, h('span', null, 'Unidad'), unidad)),
    h('div', { class: 'opciones dos' },
      h('label', { class: 'campo' }, h('span', null, 'Mínimo (avisa)'), minimo),
      inicial ? h('label', { class: 'campo' }, h('span', null, 'Hay ahora'), inicial) : h('span')),
    h('label', { class: 'campo' }, h('span', null, 'Ubicación'), ubicacion),
    h('button', {
      class: 'btn', onclick: (ev) => conBoton(ev.currentTarget, async () => {
        const r = await cargar('guardarStock', {
          id_stock: s ? s.id_stock : undefined, repuesto: repuesto.value.trim(), medida: medida.value.trim(), unidad: unidad.value.trim(),
          minimo: minimo.value, ubicacion: ubicacion.value.trim(), cantidad_inicial: inicial ? inicial.value : undefined, clase
        });
        aviso(r.mensaje, 'ok');
        cerrar();
        alCambiar();
      })
    }, 'Guardar'),
    s ? h('button', {
      class: s.activo === 'SI' ? 'btn btn-peligro' : 'btn btn-secundario', onclick: (ev) => conBoton(ev.currentTarget, async () => {
        await cargar('guardarStock', { id_stock: s.id_stock, repuesto: s.repuesto, medida: s.medida, unidad: s.unidad, minimo: s.minimo, ubicacion: s.ubicacion, clase: s.clase, activo: s.activo === 'SI' ? 'NO' : 'SI' });
        cerrar();
        alCambiar();
      })
    }, s.activo === 'SI' ? 'Dejar de controlar este stock' : 'Volver a controlarlo') : null,
    h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cancelar')
  ]);
}

// ---------- Usados ----------

let filtroUsados = { texto: '', desde: '', hasta: '' };

async function vistaUsados(cont) {
  const caja = h('div');
  const buscar = async () => {
    poner(caja, cargando());
    try {
      const lista = await llamar('listarUsadosAdmin', filtroUsados);
      poner(caja, lista.length ? lista.map(u => h('div', { class: 'tarjeta' },
        h('div', { class: 'fila' }, h('span', { class: 'negrita crece' }, (esMaterial(u) ? '🧰 ' : '') + u.cantidad + ' × ' + u.repuesto), u.id_stock ? h('span', { class: 'etiqueta est-ok' }, '📦 del stock') : null),
        h('div', { class: 'maquina-detalle' }, u.maquina + (u.detalle ? ' · ' + u.detalle : '')),
        h('div', { class: 'suave chico' }, fechaHora(u.fecha) + ' · ' + u.cargado_por + ' · ' + ({ falla: 'reparación', trabajo: 'trabajo', preventivo: 'preventivo' }[u.origen] || 'reparación'))))
        : vacio('No hay repuestos ni materiales usados con estos filtros.'));
    } catch (e) { avisoError(e); poner(caja, vacio(e.message)); }
  };
  poner(cont,
    h('input', { type: 'search', placeholder: '🔍 Repuesto, material o máquina…', value: filtroUsados.texto, onchange: (ev) => { filtroUsados.texto = ev.target.value.trim(); buscar(); } }),
    h('div', { class: 'opciones dos', style: { marginTop: '8px' } },
      h('label', { class: 'campo', style: { margin: 0 } }, h('span', null, 'Desde'), h('input', { type: 'date', value: filtroUsados.desde, onchange: (ev) => { filtroUsados.desde = ev.target.value; buscar(); } })),
      h('label', { class: 'campo', style: { margin: 0 } }, h('span', null, 'Hasta'), h('input', { type: 'date', value: filtroUsados.hasta || hoyISO(), onchange: (ev) => { filtroUsados.hasta = ev.target.value; buscar(); } }))),
    caja);
  await buscar();
}

// ---------- Catálogo general ----------

async function vistaCatalogo(cont) {
  const lista = await llamar('catalogoGeneral');
  const recargar = () => { invalidarDatos(); ir('admin/repuestos/catalogo'); };
  let texto = '';
  const caja = h('div');
  const dibujar = () => {
    const t = normalizar(texto);
    const vis = lista.filter(x => !t || normalizar(nombre(x) + ' ' + x.maquinas.join(' ')).includes(t));
    poner(caja, vis.length ? vis.map(x => h('div', { class: 'tarjeta' },
      h('div', { class: 'fila' }, h('span', { class: 'negrita crece' }, nombreC(x)),
        x.en_stock !== null ? h('span', { class: 'etiqueta est-ok' }, '📦 hay ' + x.en_stock) : null),
      h('div', { class: 'maquina-detalle' }, esMaterial(x) ? 'Material (no es de ninguna máquina · se edita en Más › Listas)' : 'Se usa en: ' + x.maquinas.join(', ')),
      h('div', { class: 'fila' },
        h('span', { class: 'suave chico crece' }, 'Pedido ' + x.veces_pedido + ' · usado ' + x.veces_usado + (x.veces_usado === 1 ? ' vez' : ' veces')),
        x.en_stock === null && !soloMira() ? h('button', { class: 'btn-link', onclick: () => editarStock(null, recargar, { repuesto: x.repuesto, medida: x.medida, clase: x.clase }) }, '+ Al stock') : null)))
      : vacio('No hay repuestos ni materiales con ese nombre.'));
  };
  dibujar();
  poner(cont,
    h('input', { type: 'search', placeholder: '🔍 Buscar repuesto o máquina…', oninput: (ev) => { texto = ev.target.value; dibujar(); } }),
    h('p', { class: 'suave chico' }, 'Todos los repuestos típicos de todas las máquinas (se cargan desde la ficha de cada máquina) y los 🧰 materiales (Más › Listas).'),
    caja);
}

// ---------- Sugeridos para stock ----------

async function vistaSugeridos(cont) {
  const lista = await llamar('sugeridosStock');
  const recargar = () => { invalidarDatos(); ir('admin/repuestos/stock'); };
  poner(cont,
    h('p', { class: 'suave' }, 'Repuestos y materiales usados 2 veces o más en los últimos 3 meses. Stock sugerido = lo que se usa en un mes; mínimo = la mitad.'),
    lista.length ? lista.map(x => h('div', { class: 'tarjeta' },
      h('div', { class: 'fila' }, h('span', { class: 'negrita crece' }, '💡 ' + nombreC(x)),
        x.en_stock !== null ? h('span', { class: 'etiqueta est-ok' }, '📦 hay ' + x.en_stock) : h('span', { class: 'etiqueta prio-1' }, 'Sin stock')),
      dato('Usado', x.veces + ' veces · ' + x.cantidad + ' u en 3 meses'),
      dato('Consumo por mes', String(x.consumo_mensual)),
      soloMira() ? null : dato('Gastado', x.gasto ? x.gasto_texto : '—'),
      dato('Sugerido', 'tener ' + x.sugerido + ', mínimo ' + x.minimo_sugerido),
      h('div', { class: 'suave chico' }, (esMaterial(x) ? 'Usado en: ' : 'En: ') + x.maquinas.join(', ')),
      x.en_stock === null && !soloMira() ? h('button', {
        class: 'btn btn-secundario', style: { marginTop: '8px' },
        onclick: () => editarStock(null, recargar, { repuesto: x.repuesto, medida: x.medida, minimo: x.minimo_sugerido, clase: x.clase })
      }, '+ Empezar a stockearlo') : null))
      : vacio('Todavía no hay datos suficientes (se necesitan repuestos usados 2 veces o más). Volvé después del primer mes de uso.'));
}
