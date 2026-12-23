/**
 * Trabajos varios (no son fallas): lista, detalle, pedir, editar, cancelar,
 * empezar, pedir repuestos y terminar.
 *  - Piden: admin y encargados. Hacen: mecánico y admin.
 *  - Editan/cancelan (solo Pendiente): quien lo pidió o el admin (lo decide el backend: puede_modificar).
 *  - 09/12/2026: los empleados de mantenimiento anotan trabajos, hacen cualquiera pendiente y cargan
 *    trabajos ya hechos. Cada trabajo lleva un rubro (Mecánica, Albañilería, Carpintería…) y puede
 *    tener fotos al terminarlo. El que lo empezó es el único que lo termina (o Juan).
 */
import { h, poner, vacio, dato, aviso, conBoton, confirmar, abrirModal, fechaHora, hace } from '../ui.js';
import { llamar, cargar } from '../api.js';
import { es, estado, datosAlDia, invalidarDatos } from '../estado.js';
import { selectorFotos, galeriaFotos } from '../fotos.js';
import { campoValorElectrico } from './electricista.js';
import { ir, ponerTitulo } from '../app.js';
import { etiquetaUrgencia } from './tareas.js';
import { formularioPedido, editorUsados, nombreConMedida } from '../repuestos-ui.js';

const URGENCIAS = ['Urgente', 'Normal', 'Cuando se pueda'];
const AYUDA_URGENCIA = { 'Urgente': 'Hoy, apenas se pueda', 'Normal': 'En estos días', 'Cuando se pueda': 'Sin apuro' };
const CLASE_ESTADO = { 'Pendiente': 'prio-1', 'En curso': 'est-mant', 'Terminado': 'est-ok', 'Cancelado': 'inactiva' };

const etiquetaEstadoTrabajo = (e) => h('span', { class: 'etiqueta ' + (CLASE_ESTADO[e] || '') }, e);

/** Elección de urgencia con botones grandes. Devuelve { elemento, valor() }. */
function eleccionUrgencia(inicial) {
  let valor = inicial || '';
  const caja = h('div', { class: 'opciones' });
  const dibujar = () => poner(caja, URGENCIAS.map((u, i) =>
    h('button', { class: 'opcion prio-' + i + (u === valor ? ' elegida' : ''), type: 'button', onclick: () => { valor = u; dibujar(); } },
      h('div', { class: 'negrita' }, u), h('div', { class: 'suave chico' }, AYUDA_URGENCIA[u]))));
  dibujar();
  return { elemento: caja, valor: () => valor };
}

/** Rubro del trabajo con botones (lista que arma Juan en Más › Listas). Devuelve { elemento, valor() }. */
function eleccionRubro(rubros, inicial) {
  let valor = inicial || '';
  const caja = h('div', { class: 'opciones dos' });
  const dibujar = () => poner(caja, rubros.map(r =>
    h('button', { class: 'opcion' + (r === valor ? ' elegida' : ''), type: 'button', onclick: () => { valor = r; dibujar(); } }, r)));
  dibujar();
  return { elemento: caja, valor: () => valor };
}

/** Quiénes hacen trabajos (el electricista, solo los de Electricidad: 09/12/2026). */
const RUBRO_ELECTRICIDAD = 'Electricidad';
// Marcelo (supervisor) hace trabajos y carga los ya hechos desde el 17/12/2026, sin valor en $
const trabaja = (t) => es('admin', 'mecanico', 'mantenimiento', 'supervisor') || (es('electricista') && (!t || t.rubro === RUBRO_ELECTRICIDAD));
/** Cargan un trabajo ya hecho (el electricista tiene su propio "Cargar un trabajo" con valor). */
const cargaHechos = () => es('admin', 'mecanico', 'mantenimiento', 'supervisor');
/** Lo hace otro (no se puede pedir repuestos ni terminar el trabajo de un compañero; Juan sí). */
const loHaceOtro = (t) => !es('admin') && t.mecanico && t.mecanico !== estado.usuario.nombre;

// ============================================================
//  Lista
// ============================================================

let filtro = 'activos';
let filtroRubro = '';

export async function pantallaTrabajos(cont) {
  const [lista, datos] = await Promise.all([llamar('listarTrabajos', { estado: filtro }), datosAlDia()]);
  const opciones = [['activos', 'Pendientes y en curso'], ['Terminado', 'Terminados'], ['Cancelado', 'Cancelados'], ['todos', 'Todos']];
  const rubros = datos.rubros || [];
  // El rubro se filtra en el celular (así no se pide otra vez la lista)
  const vis = filtroRubro ? lista.filter(t => t.rubro === filtroRubro) : lista;
  const selRubro = h('select', { onchange: (ev) => { filtroRubro = ev.target.value; ir('registro/trabajos'); } },
    h('option', { value: '' }, 'Todos los rubros'),
    rubros.map(r => h('option', { value: r, selected: r === filtroRubro }, r)));

  poner(cont,
    es('admin', 'encargado', 'supervisor') ? h('button', { class: 'btn', onclick: () => ir('pedir-trabajo') }, '+ Pedir un trabajo')
      : es('mecanico', 'mantenimiento', 'electricista') ? h('button', { class: 'btn', onclick: () => ir('pedir-trabajo') }, '📝 Anotar un trabajo pendiente') : null,
    cargaHechos() ? h('button', { class: 'btn btn-secundario', onclick: () => ir('trabajo-hecho') }, '✅ Cargar un trabajo ya hecho') : null,
    h('div', { class: 'filtros' }, opciones.map(([v, t]) =>
      h('button', { class: 'filtro' + (filtro === v ? ' elegido' : ''), onclick: () => { filtro = v; ir('registro/trabajos'); } }, t))),
    rubros.length && !es('electricista') ? h('label', { class: 'campo' }, selRubro) : null,
    vis.length ? vis.map(tarjetaTrabajo) : vacio(filtro === 'activos' ? '🟢 No hay trabajos pendientes.' : 'No hay trabajos.'));
}

export function tarjetaTrabajo(t) {
  return h('button', { class: 'tarjeta tarjeta-tocable', onclick: () => ir('trabajo/' + t.id_trabajo) },
    h('div', { class: 'fila' },
      h('span', { class: 'negrita crece' }, '🛠️ ' + t.donde),
      t.estado === 'Pendiente' ? etiquetaUrgencia(t.urgencia) : etiquetaEstadoTrabajo(t.estado)),
    h('div', { class: 'maquina-detalle' }, (t.rubro ? t.rubro + ' · ' : '') + t.descripcion + ((t.fotos_pedido || []).length ? ' 📷' : '')),
    h('div', { class: 'suave chico', style: { marginTop: '4px' } },
      t.estado === 'En curso' ? '🔧 ' + t.mecanico + ' · empezó ' + hace(t.inicio)
        : t.estado === 'Terminado' ? '✅ ' + t.mecanico + ' · ' + fechaHora(t.fin) + (t.tiempo_texto ? ' · llevó ' + t.tiempo_texto : '')
          : 'Pidió ' + t.pedido_por + ' · ' + hace(t.fecha_pedido)));
}

// ============================================================
//  Pedir un trabajo (admin, encargado)
// ============================================================

export async function pantallaPedirTrabajo(cont, [idMaquina]) {
  const datos = await datosAlDia();
  const maquinas = datos.maquinas.filter(m => m.activa === 'SI' && m.sector !== 'Externas')
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  const maquina = h('select', null,
    h('option', { value: '' }, 'No es sobre una máquina'),
    maquinas.map(m => h('option', { value: m.id_maquina, selected: m.id_maquina === idMaquina }, m.nombre)));
  const lugar = h('input', { type: 'text', placeholder: 'Ej: Depósito, vestuario, pasillo…', maxlength: 120 });
  const cajaLugar = h('label', { class: 'campo' }, h('span', null, '¿Dónde?'), lugar);
  const mostrarLugar = () => cajaLugar.classList.toggle('oculto', !!maquina.value);
  maquina.addEventListener('change', mostrarLugar);
  mostrarLugar();
  const descripcion = h('textarea', { placeholder: 'Qué hay que hacer', maxlength: 2000 });
  // El mecánico y los de mantenimiento anotan algo para no olvidarse (05/12 y 09/12/2026)
  const mecanico = es('mecanico', 'mantenimiento', 'electricista');
  // El electricista anota trabajos de Electricidad: el rubro va fijo (09/12/2026)
  const rubroFijo = es('electricista') ? RUBRO_ELECTRICIDAD : '';
  // El mecánico anota algo que vio y no es urgente: por defecto "Cuando se pueda" (05/12/2026)
  const urgencia = eleccionUrgencia(es('mecanico') ? 'Cuando se pueda' : 'Normal');
  // Fotos de qué hay que hacer y dónde, para todos los roles (23/12/2026). Se achican en el celular.
  const selector = selectorFotos({ texto: 'Mostrá qué hay que hacer y dónde (opcionales, hasta 3)' });
  const rubro = eleccionRubro(datos.rubros || [], '');

  async function enviar(boton) {
    if (!maquina.value && !lugar.value.trim()) return aviso('Elegí la máquina o escribí dónde es.', 'error');
    if (!descripcion.value.trim()) return aviso('Contá qué hay que hacer.', 'error');
    if (!rubroFijo && (datos.rubros || []).length && !rubro.valor()) return aviso('Elegí el rubro.', 'error');
    await conBoton(boton, async () => {
      const r = await cargar('pedirTrabajo', {
        id_maquina: maquina.value || undefined, lugar: maquina.value ? undefined : lugar.value.trim(),
        descripcion: descripcion.value.trim(), urgencia: urgencia.valor(), rubro: rubroFijo || rubro.valor() || undefined,
        fotos: selector.fotos()
      });
      aviso(r.mensaje || (mecanico ? 'Trabajo anotado.' : 'Trabajo pedido.'), 'ok', 6);
      ir(idMaquina ? 'maquina/' + idMaquina : 'inicio');
    });
  }

  poner(cont,
    h('p', { class: 'suave' }, mecanico
      ? 'Para dejar anotado algo que hay que hacer más adelante (ej: revisando una máquina viste que hay que cambiar una cadena). Te va a aparecer en el Inicio.'
      : 'Para pedirle al mecánico algo que no es una falla: instalar, fabricar, mejorar, mover una máquina…'),
    h('label', { class: 'campo' }, h('span', null, 'Máquina'), maquina),
    cajaLugar,
    h('label', { class: 'campo' }, h('span', null, 'Qué hay que hacer'), descripcion),
    h('h2', null, 'Fotos'), selector.elemento,
    rubroFijo ? h('p', { class: 'suave' }, '⚡ Rubro: ' + rubroFijo) : (datos.rubros || []).length ? [h('h2', null, 'Rubro'), rubro.elemento] : null,
    h('h2', null, 'Urgencia'), urgencia.elemento,
    es('mantenimiento', 'electricista') ? h('p', { class: 'suave chico' }, 'A Juan le llega un aviso solo si es Urgente.') : null,
    h('button', { class: 'btn', onclick: (ev) => enviar(ev.currentTarget) }, mecanico ? 'Anotar trabajo' : 'Pedir trabajo'),
    h('button', { class: 'btn btn-secundario', onclick: () => history.back() }, 'Cancelar'));
}

// ============================================================
//  Detalle de un trabajo
// ============================================================

export async function pantallaTrabajo(cont, [idTrabajo]) {
  const t = await llamar('detalleTrabajo', { id_trabajo: idTrabajo });
  ponerTitulo('Trabajo · ' + t.donde);
  const puedeHacer = trabaja(t);
  const recargar = () => ir('trabajo/' + idTrabajo);
  const acciones = [];

  if (puedeHacer && t.estado === 'Pendiente') {
    acciones.push(h('button', {
      class: 'btn btn-amarillo', onclick: async (ev) => {
        const boton = ev.currentTarget;
        const ok = await confirmar({
          titulo: 'Empezar trabajo',
          texto: t.id_maquina ? 'Mientras trabajás, ' + t.donde + ' queda "En mantenimiento".' : '¿Empezás este trabajo?',
          si: 'Sí, empiezo'
        });
        if (!ok) return;
        await conBoton(boton, async () => {
          const r = await cargar('empezarTrabajo', { id_trabajo: idTrabajo });
          aviso(r.mensaje, 'ok');
          invalidarDatos();
          recargar();
        });
      }
    }, '🔧 Empezar trabajo'));
  }
  if (puedeHacer && t.estado === 'En curso' && !loHaceOtro(t)) {
    acciones.push(h('button', { class: 'btn', onclick: () => ir('pedido-trabajo/' + idTrabajo) }, '🛒 Pedir repuestos'));
    acciones.push(h('button', { class: 'btn btn-verde', onclick: () => ir('terminar-trabajo/' + idTrabajo) }, '✅ Terminar trabajo'));
  }
  if (t.puede_modificar) {
    acciones.push(h('button', { class: 'btn btn-secundario', onclick: () => editarTrabajo(t, recargar) }, '✏️ Cambiar'));
    acciones.push(h('button', {
      class: 'btn btn-peligro', onclick: () => {
        const motivo = h('input', { type: 'text', placeholder: 'Motivo (opcional)', maxlength: 500 });
        abrirModal(cerrar => [
          h('h2', null, 'Cancelar trabajo'),
          h('p', null, '¿Cancelás "' + t.descripcion + '"?'),
          h('label', { class: 'campo' }, motivo),
          h('button', {
            class: 'btn btn-rojo', onclick: (ev) => conBoton(ev.currentTarget, async () => {
              await cargar('cancelarTrabajo', { id_trabajo: idTrabajo, motivo: motivo.value.trim() });
              aviso('Trabajo cancelado.', 'ok');
              cerrar();
              recargar();
            })
          }, 'Sí, cancelar'),
          h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'No')
        ]);
      }
    }, 'Cancelar trabajo'));
  }
  if (t.id_maquina) acciones.push(h('button', { class: 'btn btn-secundario', onclick: () => ir('maquina/' + t.id_maquina) }, '🏭 Ver la máquina'));

  poner(cont,
    h('div', { class: 'tarjeta' },
      h('div', { class: 'fila' },
        h('span', { class: 'negrita crece' }, '🛠️ ' + t.donde),
        t.estado === 'Pendiente' ? etiquetaUrgencia(t.urgencia) : etiquetaEstadoTrabajo(t.estado)),
      h('p', null, t.descripcion),
      galeriaFotos(t.fotos_pedido),
      dato('Estado', t.estado),
      dato('Urgencia', t.cargado_hecho === 'SI' ? '' : t.urgencia),
      dato('Rubro', t.rubro || ''),
      dato(t.cargado_hecho === 'SI' ? 'Cargó' : 'Pidió', t.pedido_por + ' · ' + fechaHora(t.fecha_pedido)),
      t.editado_por ? dato('Cambiado por', t.editado_por + ' · ' + fechaHora(t.fecha_edicion)) : null,
      t.mecanico ? dato('Lo hace', t.mecanico) : null,
      t.inicio ? dato('Empezó', fechaHora(t.inicio)) : null,
      t.fin ? dato('Terminó', fechaHora(t.fin)) : null,
      t.tiempo_texto ? dato('Tiempo', t.tiempo_texto) : null,
      t.cancelado_por ? dato('Cancelado por', t.cancelado_por + (t.motivo_cancelacion ? ' · ' + t.motivo_cancelacion : '')) : null),
    t.trabajo_realizado ? [h('h2', null, 'Qué se hizo'), h('div', { class: 'tarjeta' }, t.trabajo_realizado, galeriaFotos(t.fotos))] : null,
    t.pedidos.length ? [h('h2', null, 'Pedidos (repuestos y materiales)'), h('div', { class: 'tarjeta' }, h('ul', { class: 'lista' }, t.pedidos.map(p =>
      h('li', null, (p.clase === 'Material' ? '🧰 ' : '') + p.cantidad + ' × ' + nombreConMedida(p) + (p.detalle ? ' — ' + p.detalle : ''),
        h('div', { class: 'suave chico' }, p.pedido_por + ' · ' + fechaHora(p.fecha))))))] : null,
    t.usados.length ? [h('h2', null, 'Repuestos y materiales usados'), h('div', { class: 'tarjeta' }, h('ul', { class: 'lista' }, t.usados.map(u =>
      h('li', null, (u.clase === 'Material' ? '🧰 ' : '') + u.cantidad + ' × ' + u.repuesto + (u.detalle ? ' — ' + u.detalle : '')))))] : null,
    h('div', { style: { height: '8px' } }),
    acciones);
}

async function editarTrabajo(t, alCambiar) {
  const datos = await datosAlDia();
  const descripcion = h('textarea', { maxlength: 2000 });
  descripcion.value = t.descripcion;
  const urgencia = eleccionUrgencia(t.urgencia);
  const rubro = eleccionRubro(datos.rubros || [], t.rubro);
  abrirModal(cerrar => [
    h('h2', null, 'Cambiar trabajo'),
    h('label', { class: 'campo' }, h('span', null, 'Qué hay que hacer'), descripcion),
    (datos.rubros || []).length ? [h('h3', null, 'Rubro'), rubro.elemento] : null,
    h('h3', null, 'Urgencia'), urgencia.elemento,
    h('button', {
      class: 'btn', onclick: (ev) => conBoton(ev.currentTarget, async () => {
        await cargar('editarTrabajo', { id_trabajo: t.id_trabajo, descripcion: descripcion.value.trim(), urgencia: urgencia.valor(), rubro: rubro.valor() || undefined });
        aviso('Trabajo actualizado.', 'ok');
        cerrar();
        alCambiar();
      })
    }, 'Guardar'),
    h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cancelar')
  ]);
}

// ============================================================
//  Pedir repuestos y terminar (admin, mecánico)
// ============================================================

async function traerEnCurso(idTrabajo) {
  const t = await llamar('detalleTrabajo', { id_trabajo: idTrabajo });
  if (t.estado !== 'En curso') throw new Error('Este trabajo no está en curso. Primero hay que tocar "Empezar trabajo".');
  return t;
}

export async function pantallaPedidoTrabajo(cont, [idTrabajo]) {
  const [t, datos] = await Promise.all([traerEnCurso(idTrabajo), datosAlDia()]);
  ponerTitulo('Pedir repuestos · ' + t.donde);
  const form = formularioPedido({ catalogo: t.catalogo, conMaquina: !!t.id_maquina, stock: datos.stock, materiales: datos.materiales || [] });

  async function enviar(boton) {
    const items = await form.confirmarEnvio();
    if (!items) return;
    await conBoton(boton, async () => {
      const r = await cargar('pedirRepuestosTrabajo', { id_trabajo: idTrabajo, items });
      aviso(r.mensaje || 'Pedido enviado.', 'ok', 5);
      ir('trabajo/' + idTrabajo);
    });
  }

  poner(cont,
    form.elementos,
    h('div', { class: 'separador' }),
    h('button', { class: 'btn', onclick: (ev) => enviar(ev.currentTarget) }, '🛒 Enviar pedido'),
    h('button', { class: 'btn btn-secundario', onclick: () => ir('trabajo/' + idTrabajo) }, 'Cancelar'));
}

export async function pantallaTerminarTrabajo(cont, [idTrabajo]) {
  const [t, datos] = await Promise.all([traerEnCurso(idTrabajo), datosAlDia()]);
  ponerTitulo('Terminar · ' + t.donde);
  const realizado = h('textarea', { placeholder: 'Qué hiciste', maxlength: 2000 });
  const usados = editorUsados([t.pedidos, t.catalogo], datos.stock, datos.materiales || [], { conParte: !!t.id_maquina });
  const selector = selectorFotos({ texto: 'Fotos del trabajo terminado (opcionales)' });
  const valor = es('electricista') ? campoValorElectrico() : null; // 09/12/2026

  async function enviar(boton) {
    if (!realizado.value.trim()) return aviso('Contá qué hiciste.', 'error');
    if (valor && !valor.valido()) return aviso('Escribí el valor de tu trabajo.', 'error');
    const ok = await confirmar({ titulo: 'Terminar trabajo', texto: '¿Terminaste "' + t.descripcion + '"?', si: 'Sí, terminé', claseSi: 'btn btn-verde' });
    if (!ok) return;
    await conBoton(boton, async () => {
      const r = await cargar('terminarTrabajo', { id_trabajo: idTrabajo, trabajo_realizado: realizado.value.trim(), repuestos_usados: usados.leer(), fotos: selector.fotos(), valor: valor ? valor.leer() : undefined });
      aviso(r.mensaje || 'Trabajo terminado.', 'ok', 6);
      invalidarDatos();
      ir('trabajo/' + idTrabajo);
    });
  }

  poner(cont,
    h('div', { class: 'tarjeta' }, h('p', { class: 'negrita' }, t.descripcion), h('p', { class: 'suave chico' }, 'Empezó ' + hace(t.inicio) + ' · el tiempo se calcula solo')),
    h('h2', null, 'Qué hiciste'), realizado,
    usados.elementos,
    h('h2', null, 'Fotos'), selector.elemento,
    valor ? valor.elementos : null,
    h('div', { class: 'separador' }),
    h('button', { class: 'btn btn-verde', onclick: (ev) => enviar(ev.currentTarget) }, '✅ Terminar trabajo'),
    h('button', { class: 'btn btn-secundario', onclick: () => ir('trabajo/' + idTrabajo) }, 'Cancelar'));
}

// ============================================================
//  Cargar un trabajo ya hecho (09/12/2026: mecánico, mantenimiento y admin)
// ============================================================

const TIEMPOS = [['', 'No sé / no importa'], ['15', '15 min'], ['30', '30 min'], ['45', '45 min'], ['60', '1 hora'], ['90', '1 h 30'],
  ['120', '2 horas'], ['180', '3 horas'], ['240', '4 horas'], ['360', '6 horas'], ['480', 'Todo el día']];

export async function pantallaTrabajoHecho(cont, [idMaquina]) {
  const datos = await datosAlDia();
  const maquinas = datos.maquinas.filter(m => m.activa === 'SI' && m.sector !== 'Externas')
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  const maquina = h('select', null,
    h('option', { value: '' }, 'No es sobre una máquina'),
    maquinas.map(m => h('option', { value: m.id_maquina, selected: m.id_maquina === idMaquina }, m.nombre)));
  const lugar = h('input', { type: 'text', placeholder: 'Ej: Baño, vestuario, techo, depósito…', maxlength: 120 });
  const cajaLugar = h('label', { class: 'campo' }, h('span', null, '¿Dónde?'), lugar);
  const mostrarLugar = () => cajaLugar.classList.toggle('oculto', !!maquina.value);
  maquina.addEventListener('change', mostrarLugar);
  mostrarLugar();
  const rubro = eleccionRubro(datos.rubros || [], '');
  const realizado = h('textarea', { placeholder: 'Qué hiciste', maxlength: 2000 });
  const tiempo = h('select', null, TIEMPOS.map(([v, t]) => h('option', { value: v }, t)));
  const usados = editorUsados([], datos.stock || [], datos.materiales || []);
  const selector = selectorFotos({ texto: 'Fotos del trabajo (opcionales)' });

  async function enviar(boton) {
    if (!maquina.value && !lugar.value.trim()) return aviso('Elegí la máquina o escribí dónde fue.', 'error');
    if (!rubro.valor()) return aviso('Elegí el rubro.', 'error');
    if (!realizado.value.trim()) return aviso('Contá qué hiciste.', 'error');
    await conBoton(boton, async () => {
      const r = await cargar('cargarTrabajoHecho', {
        id_maquina: maquina.value || undefined, lugar: maquina.value ? undefined : lugar.value.trim(),
        rubro: rubro.valor(), trabajo_realizado: realizado.value.trim(), minutos: tiempo.value ? Number(tiempo.value) : undefined,
        repuestos_usados: usados.leer(), fotos: selector.fotos()
      });
      aviso(r.mensaje || 'Trabajo cargado.', 'ok', 6);
      invalidarDatos();
      ir(idMaquina ? 'maquina/' + idMaquina : 'inicio');
    });
  }

  poner(cont,
    h('p', { class: 'suave' }, 'Para anotar algo que ya hiciste y no estaba en la lista de pendientes. Le llega el aviso a Juan.'),
    h('label', { class: 'campo' }, h('span', null, 'Máquina'), maquina),
    cajaLugar,
    h('h2', null, 'Rubro'), rubro.elemento,
    h('h2', null, 'Qué hiciste'), realizado,
    h('label', { class: 'campo' }, h('span', null, '¿Cuánto tardaste?'), tiempo),
    usados.elementos,
    h('h2', null, 'Fotos'), selector.elemento,
    h('div', { class: 'separador' }),
    h('button', { class: 'btn btn-verde', onclick: (ev) => enviar(ev.currentTarget) }, '✅ Cargar trabajo'),
    h('button', { class: 'btn btn-secundario', onclick: () => history.back() }, 'Cancelar'));
}
