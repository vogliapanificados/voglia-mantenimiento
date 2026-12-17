/**
 * Listado de máquinas (con buscador y filtros por estado) y detalle de una máquina
 * con su falla abierta y las acciones que puede hacer cada rol.
 */
import {
  h, poner, vacio, dato, aviso, confirmar, conBoton, abrirModal,
  claseEstado, iconoEstado, etiquetaPrioridad, rangoPrioridad,
  fecha, fechaHora, hace, normalizar, ESTADOS
} from '../ui.js';
import { llamar, cargar } from '../api.js';
import { es, recargarDatos, invalidarDatos, soloMira, veTodo } from '../estado.js';
import { ir, ponerTitulo } from '../app.js';
import { abrirEditarMaquina } from './admin.js';
import { galeriaFotos, galeriaFotosMaquina, selectorFotos, NITIDA } from '../fotos.js';
import { tarjetaTrabajo } from './trabajos.js';
import { marcarReciente } from './reportar.js';
import { tarjetaPreventivo } from './preventivo.js';
import { rutaMaquinaElectricista } from './electricista.js';
import { estado as estadoApp } from '../estado.js';

// Se recuerdan entre visitas a la pantalla
let textoBuscado = '';
let filtroEstado = 'Todas';
let filtroSector = 'Todos';

// ============================================================
//  Listado
// ============================================================

export async function pantallaMaquinas(cont) {
  const datos = await recargarDatos();
  const maquinas = datos.maquinas
    .filter(m => m.activa === 'SI')
    .sort((a, b) => ordenEstado(a) - ordenEstado(b) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));

  const lista = h('div');
  const filtros = h('div', { class: 'filtros' });
  const filtrosSector = h('div', { class: 'filtros' });
  const sectores = datos.sectores.map(s => s.sector).filter(s => maquinas.some(m => m.sector === s));
  if (maquinas.some(m => !m.sector)) sectores.push('Sin sector');
  if (filtroSector !== 'Todos' && !sectores.includes(filtroSector)) filtroSector = 'Todos';
  const buscador = h('input', {
    type: 'search', placeholder: '🔍 Buscar por nombre o tipo…', value: textoBuscado,
    oninput: (ev) => { textoBuscado = ev.target.value; dibujar(); }
  });

  function dibujar() {
    const t = normalizar(textoBuscado.trim());
    const enSector = (m) => filtroSector === 'Todos' || (m.sector || 'Sin sector') === filtroSector;
    const porTexto = maquinas.filter(m => enSector(m) &&
      (!t || normalizar(m.nombre + ' ' + m.tipo + ' ' + m.marca + ' ' + m.sector).includes(t)));

    poner(filtrosSector, sectores.length > 1 ? ['Todos', ...sectores].map(s =>
      h('button', { class: 'filtro' + (filtroSector === s ? ' elegido' : ''), onclick: () => { filtroSector = s; dibujar(); } },
        s === 'Todos' ? 'Todos los sectores' : s)) : null);

    poner(filtros, ['Todas', ...ESTADOS].map(e => {
      const n = e === 'Todas' ? porTexto.length : porTexto.filter(m => m.estado === e).length;
      if (e === 'En mantenimiento' && !n && filtroEstado !== e) return null; // solo si hay alguna
      const texto = e === 'Todas' ? 'Todas' : e === 'Funcionando normalmente' ? '🟢 Funcionando' : iconoEstado(e) + ' ' + e;
      return h('button', { class: 'filtro' + (filtroEstado === e ? ' elegido' : ''), onclick: () => { filtroEstado = e; dibujar(); } },
        texto + ' (' + n + ')');
    }));

    const visibles = porTexto.filter(m => filtroEstado === 'Todas' || m.estado === filtroEstado);
    poner(lista, visibles.length ? visibles.map(tarjetaMaquina)
      : vacio(maquinas.length ? 'No hay máquinas que coincidan.' : 'Todavía no hay máquinas cargadas.' +
        (es('admin') ? ' Cargalas desde Admin › Máquinas o con la pestaña Importar de la planilla.' : '')));
  }

  dibujar();
  poner(cont, h('div', { class: 'buscador' }, buscador), filtrosSector, filtros, lista);
}

/** Primero las que tienen problemas (por prioridad), después las que funcionan. */
function ordenEstado(m) {
  if (!m.incidente) return m.estado === 'En mantenimiento' ? 50 : 100;
  return rangoPrioridad(m.incidente.prioridad) * 2 + (m.estado === 'En falla' ? 0 : 1);
}

export function tarjetaMaquina(m) {
  const inc = m.incidente;
  return h('button', { class: 'tarjeta tarjeta-tocable maquina ' + claseEstado(m.estado), onclick: () => ir(es('electricista') ? rutaMaquinaElectricista(m.id_maquina, m.estado) : 'maquina/' + m.id_maquina) },
    h('div', { class: 'fila' },
      h('div', { class: 'maquina-nombre crece' }, m.nombre),
      h('span', { class: 'etiqueta etiqueta-estado' }, m.estado === 'Funcionando normalmente' ? 'Funcionando' : m.estado)),
    m.sector ? h('div', { class: 'maquina-detalle' }, '📍 ' + m.sector) : null,
    inc ? h('div', { class: 'maquina-detalle' },
      etiquetaPrioridad(inc.prioridad), ' ', inc.tipo_falla, ' · ', hace(inc.fecha_falla)) : null,
    inc && inc.mecanico ? h('div', { class: 'maquina-detalle' },
      '🔧 ' + inc.mecanico + ' trabajando ' + hace(inc.inicio_reparacion).replace('hace ', 'desde hace ')) : null);
}

// ============================================================
//  Detalle de una máquina
// ============================================================

export async function pantallaMaquina(cont, [idMaquina]) {
  const d = await llamar('detalleMaquina', { id_maquina: idMaquina });
  const m = d.maquina;
  marcarReciente(idMaquina);
  const inc = d.incidente;
  ponerTitulo(m.nombre);

  const activa = m.activa === 'SI';
  const externa = m.sector === 'Externas'; // la atiende un service: solo el admin la gestiona
  // Externas: admin y encargado principal (llamar al service / registrar la visita)
  // 09/12/2026: también los de mantenimiento (cualquier falla) y el electricista (solo las eléctricas)
  const puedeReparar = externa ? es('admin', 'supervisor')
    : es('admin', 'mecanico', 'mantenimiento', 'supervisor') || (es('electricista') && !!(inc && inc.es_electrica)); // Marcelo desde el 16/12/2026
  // La reparación que hace otro la cierra él (o Juan / el mecánico)
  const deOtro = !!(inc && inc.mecanico && inc.mecanico !== estadoApp.usuario.nombre) && !es('admin', 'mecanico');
  const recargar = () => { invalidarDatos(); ir('maquina/' + idMaquina); };

  const acciones = [];
  if (activa) {
    if (!inc) {
      acciones.push(h('button', { class: 'btn btn-rojo', onclick: () => ir('falla/' + idMaquina) }, '⚠️ Cargar falla'));
    } else {
      if (puedeReparar && m.estado === 'En falla') {
        acciones.push(h('button', {
          class: 'btn btn-amarillo',
          onclick: async (ev) => {
            const boton = ev.currentTarget; // hay que guardarlo antes del await (después queda vacío)
            const ok = await confirmar(externa
              ? { titulo: 'Llamé al service', texto: '¿Ya llamaste al service por ' + m.nombre + '? La máquina queda "En reparación" hasta que registres la visita.', si: 'Sí, ya llamé' }
              : { titulo: 'Empezar reparación', texto: '¿Empezás a trabajar en ' + m.nombre + '? Se le avisa a Juan.', si: 'Sí, empiezo' });
            if (!ok) return;
            await conBoton(boton, async () => {
              const r = await cargar('iniciarReparacion', { id_maquina: idMaquina });
              aviso(r.mensaje || 'Reparación iniciada.', 'ok');
              recargar();
            });
          }
        }, externa ? '📞 Llamé al service' : '🔧 Empezar reparación'));
      }
      if (puedeReparar && m.estado === 'En reparación' && externa) {
        acciones.push(h('button', { class: 'btn btn-verde', onclick: () => ir('cierre-externa/' + idMaquina) }, '✅ Registrar visita y cerrar'));
      } else if (puedeReparar && m.estado === 'En reparación' && !deOtro) {
        acciones.push(h('button', { class: 'btn', onclick: () => ir('pedido/' + idMaquina) }, '🛒 Pedir repuestos'));
        acciones.push(h('button', { class: 'btn btn-verde', onclick: () => ir('cierre/' + idMaquina) }, '✅ Cerrar reparación'));
      }
      acciones.push(h('button', { class: 'btn btn-secundario', onclick: () => ir('falla/' + idMaquina) }, '➕ Agregar otra falla / nota'));
    }
  }
  // Encargado principal: puede pedir repuestos para la máquina sin que haya una reparación en curso
  // (si la está reparando él, el botón ya está arriba junto a "Cerrar reparación")
  if (activa && !externa && soloMira() && !(inc && m.estado === 'En reparación' && !deOtro)) {
    acciones.splice(1, 0, h('button', { class: 'btn', onclick: () => ir('pedido/' + idMaquina) }, '🛒 Pedir repuestos'));
  }
  if (activa && es('electricista')) {
    acciones.unshift(h('button', { class: 'btn btn-verde', onclick: () => ir('trabajo-electrico/' + idMaquina) }, '⚡ Cargar un trabajo en esta máquina'));
  }
  if (activa && !externa && es('admin', 'encargado', 'mecanico', 'supervisor', 'mantenimiento', 'electricista')) {
    acciones.push(h('button', { class: 'btn btn-secundario', onclick: () => ir('pedir-trabajo/' + idMaquina) },
      es('mecanico', 'mantenimiento', 'electricista') ? '📝 Anotar un trabajo pendiente' : '🛠️ Pedir un trabajo en esta máquina'));
  }
  // Un trabajo que ya se hizo en esta máquina (09/12/2026)
  if (activa && !externa && es('admin', 'mecanico', 'mantenimiento', 'supervisor')) { // Marcelo desde el 17/12/2026
    acciones.push(h('button', { class: 'btn btn-secundario', onclick: () => ir('trabajo-hecho/' + idMaquina) }, '✅ Cargar un trabajo ya hecho'));
  }
  acciones.push(h('button', { class: 'btn btn-secundario', onclick: () => ir('historial/' + idMaquina) }, '📋 Ver historial'));

  poner(cont,
    h('div', { class: 'estado-grande ' + claseEstado(m.estado) }, iconoEstado(m.estado) + ' ' + m.estado),
    d._pendiente ? h('p', { class: 'suave' }, '⏳ Incluye cargas que todavía se están enviando.') : null,
    d._armada_sin_conexion ? h('p', { class: 'suave' }, '📵 Sin conexión: se muestra lo básico de la máquina (el detalle completo aparece cuando vuelva la señal).') : null,
    !activa ? h('div', { class: 'tarjeta' }, h('span', { class: 'etiqueta inactiva' }, 'Dada de baja'),
      ' Esta máquina no aparece en el listado.') : null,
    externa && activa ? h('p', { class: 'suave chico' }, '🧰 Equipo de Externas: lo atiende un service externo' +
      (veTodo() ? '.' : '. Cargá la falla y Juan llama al service.')) : null,
    inc ? tarjetaIncidente(inc) : null,
    (d.trabajos || []).length ? [h('h2', null, 'Trabajos varios'), d.trabajos.map(tarjetaTrabajo)] : null,
    (d.preventivos || []).length && es('admin', 'mecanico', 'supervisor', 'mantenimiento') ? [h('h2', null, 'Preventivo'), d.preventivos.map(tarjetaPreventivo)] : null,
    acciones,
    seccionFotos(m, d.fotos_maquina || []),
    tarjetaFicha(m, d.service),
    seccionRepuestos(idMaquina, d.catalogo || [], recargar)); // 16/12/2026: la ven todos
}

// ---------- Fotos de la máquina (decidido con Juan: hasta 6, con nombre; solo el admin sube y borra) ----------

const TIPOS_FOTO = ['Máquina', 'Chapa del motor', 'Chapa de la máquina', 'Tablero eléctrico', 'Otra'];
const MAX_FOTOS_MAQUINA = 6;

function seccionFotos(m, fotos) {
  const admin = es('admin');
  if (!fotos.length && !admin) return null;
  const recargar = () => ir('maquina/' + m.id_maquina);
  const borrar = async (f) => {
    const ok = await confirmar({ titulo: 'Borrar foto', texto: '¿Borrás la foto "' + f.tipo + (f.nota ? ' · ' + f.nota : '') + '"? Va a la papelera de Drive.', si: 'Borrar', claseSi: 'btn btn-rojo' });
    if (!ok) return;
    try { const r = await cargar('borrarFotoMaquina', { id_foto: f.id_foto }); aviso(r.mensaje, 'ok'); recargar(); }
    catch (e) { aviso(e.message, 'error'); }
  };
  return [
    h('h2', null, '📷 Fotos' + (fotos.length ? ' (' + fotos.length + ')' : '')),
    fotos.length ? galeriaFotosMaquina(fotos, admin ? borrar : null)
      : h('p', { class: 'suave' }, 'Todavía no tiene fotos. Sumá la de la máquina y la de la chapa del motor para tener las especificaciones a mano.'),
    admin && fotos.length < MAX_FOTOS_MAQUINA
      ? h('button', { class: 'btn btn-secundario', onclick: () => agregarFotoMaquina(m, recargar) }, '📷 Agregar foto')
      : null,
    admin && fotos.length >= MAX_FOTOS_MAQUINA ? h('p', { class: 'suave chico' }, 'Tiene ' + MAX_FOTOS_MAQUINA + ' fotos (el máximo). Borrá una para agregar otra.') : null
  ];
}

/** Ventana para subir una foto: qué es, una nota opcional y la foto (con señal: es del admin). */
function agregarFotoMaquina(m, alGuardar) {
  let tipo = '';
  const botonesTipo = h('div', { class: 'opciones' });
  const dibujarTipos = () => poner(botonesTipo, TIPOS_FOTO.map(t =>
    h('button', { class: 'opcion' + (t === tipo ? ' elegida' : ''), type: 'button', onclick: () => { tipo = t; dibujarTipos(); } }, t)));
  dibujarTipos();
  const nota = h('input', { type: 'text', maxlength: 80, placeholder: 'Nota (opcional): ej. Motor 2, motor de la cuchilla' });
  const selector = selectorFotos({ maximo: 1, texto: 'La foto', nitidez: NITIDA });
  abrirModal(cerrar => [
    h('h2', null, 'Foto de ' + m.nombre),
    h('p', { class: 'suave chico' }, '¿Qué es?'),
    botonesTipo,
    h('label', { class: 'campo' }, h('span', null, 'Nota'), nota),
    selector.elemento,
    h('div', { class: 'fila-botones' },
      h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cancelar'),
      h('button', {
        class: 'btn', onclick: (ev) => {
          if (!tipo) return aviso('Elegí qué es la foto.', 'error');
          const foto = selector.fotos()[0];
          if (!foto) return aviso('Falta la foto.', 'error');
          conBoton(ev.currentTarget, async () => {
            const r = await cargar('subirFotoMaquina', { id_maquina: m.id_maquina, tipo, nota: nota.value.trim(), foto });
            aviso(r.mensaje || 'Foto guardada.', 'ok');
            cerrar();
            alGuardar();
          });
        }
      }, 'Guardar foto'))
  ]);
}

/** Ficha técnica: sector, modelo, serie, año, datos eléctricos y (solo admin) service técnico. */
function tarjetaFicha(m, service) {
  const filas = [
    dato('Sector', m.sector || 'Sin sector'),
    dato('Modelo', m.modelo), dato('N° de serie', m.serie), dato('Año', m.anio),
    dato('Potencia', m.potencia), dato('Tensión', m.tension)
  ];
  return [
    h('h2', null, 'Ficha técnica'),
    h('div', { class: 'tarjeta' }, filas,
      service ? h('div', { class: 'dato' },
        h('span', null, 'Service técnico'),
        h('span', null, service.empresa + (service.contacto ? ' (' + service.contacto + ')' : ''),
          service.telefono ? h('div', null, h('a', { href: 'tel:' + service.telefono.replace(/[^\d+]/g, '') }, '📞 ' + service.telefono)) : null)) : null,
      es('admin') ? h('button', { class: 'btn-link', onclick: () => abrirEditarMaquina(m, () => { invalidarDatos(); ir('maquina/' + m.id_maquina); }) }, 'Editar ficha') : null)
  ];
}

/** Datos de la falla abierta: prioridad, descripción, notas, reparación y pedidos. */
export function tarjetaIncidente(inc) {
  // Agrupa los ítems de los pedidos por id_pedido
  const pedidos = {};
  (inc.pedidos || []).forEach(p => { (pedidos[p.id_pedido] = pedidos[p.id_pedido] || []).push(p); });

  return h('div', { class: 'tarjeta' },
    h('div', { class: 'fila' }, h('h3', { class: 'crece', style: { margin: 0 } }, 'Falla abierta'), etiquetaPrioridad(inc.prioridad)),
    h('p', { class: 'negrita' }, inc.tipo_falla),
    h('p', null, inc.descripcion),
    galeriaFotos(inc.fotos_falla),
    h('p', { class: 'suave chico' }, 'Cargó ' + inc.cargado_por + ' · ' + fechaHora(inc.fecha_falla) + ' (' + hace(inc.fecha_falla) + ')'),
    inc.mecanico ? h('p', { class: 'chico' }, '🔧 ' + inc.mecanico + ' empezó la reparación el ' + fechaHora(inc.inicio_reparacion)) : null,

    inc.notas && inc.notas.length ? [
      h('h3', null, 'Notas agregadas (' + inc.notas.length + ')'),
      h('ul', { class: 'lista' }, inc.notas.map(n => h('li', null,
        h('div', null, n.nota),
        galeriaFotos(n.fotos),
        h('div', { class: 'suave chico' }, n.tipo_falla + ' · ' + n.prioridad + (n.subio_prioridad === 'SI' ? ' ⬆️ subió la prioridad' : '')),
        h('div', { class: 'suave chico' }, n.cargado_por + ' · ' + fechaHora(n.fecha)))))
    ] : null,

    Object.keys(pedidos).length ? [
      h('h3', null, 'Pedidos (repuestos y materiales)'),
      h('ul', { class: 'lista' }, Object.values(pedidos).map(items => h('li', null,
        h('div', { class: 'suave chico' }, items[0].pedido_por + ' · ' + fechaHora(items[0].fecha)),
        items.map(p => h('div', null, '• ' + (p.clase === 'Material' ? '🧰 ' : '') + p.cantidad + ' × ' + p.repuesto + (p.medida ? ' (' + p.medida + ')' : '') + (p.detalle ? ' — ' + p.detalle : ''))))))
    ] : null);
}

/**
 * Repuestos de la máquina (16/12/2026, la ven todos): cada repuesto con la parte de la máquina donde va,
 * cuándo se cambió por última vez y cuántas veces. Tocándolo se ve cada cambio (fecha, quién, en qué).
 * Se arma sola con los repuestos que se piden y se usan; solo Juan agrega, quita y corrige la parte.
 */
function seccionRepuestos(idMaquina, catalogoRecibido, recargar) {
  // Sin conexión la ficha se arma con lo guardado: puede venir sin los cambios
  const catalogo = catalogoRecibido.map(r => Object.assign({ veces: 0, cambios: [] }, r, { cambios: r.cambios || [] }));
  const nombre = (r) => r.repuesto + (r.medida ? ' (' + r.medida + ')' : '');
  const veces = (n) => n === 1 ? '1 vez' : n + ' veces';
  const lista = catalogo.length
    ? catalogo.map(r => h('div', { class: 'tarjeta tarjeta-tocable repuesto-maquina', role: 'button', onclick: () => verCambios(r) },
        h('div', { class: 'fila' },
          h('span', { class: 'negrita crece' }, '🔩 ' + nombre(r)),
          r.veces ? h('span', { class: 'etiqueta' }, '🔁 ' + veces(r.veces)) : null),
        r.parte ? h('div', { class: 'maquina-detalle' }, '📍 ' + r.parte) : null,
        h('div', { class: 'suave chico', style: { marginTop: '4px' } },
          r.veces ? 'Último cambio: ' + fecha(r.ultimo_cambio) + (r.cambios[0] && r.cambios[0].cargado_por ? ' · ' + r.cambios[0].cargado_por : '')
            : 'Todavía no se cambió')))
    : h('p', { class: 'suave chico' }, 'Todavía no hay repuestos para esta máquina. Se van sumando solos cuando se piden o se cargan repuestos usados.');

  function verCambios(r) {
    abrirModal(cerrar => [
      h('h2', null, '🔩 ' + nombre(r)),
      r.parte ? h('p', null, '📍 ' + r.parte) : (es('admin') ? h('p', { class: 'suave' }, 'Sin parte cargada.') : null),
      es('admin') ? h('div', { class: 'fila-botones' },
        h('button', { class: 'btn btn-chico btn-secundario', onclick: () => { cerrar(); editarParte(r); } }, '✏️ Parte'),
        h('button', { class: 'btn btn-chico btn-secundario', style: { color: 'var(--rojo)' }, onclick: () => { cerrar(); quitar(r); } }, 'Quitar de la máquina')) : null,
      h('h3', null, r.veces ? 'Se cambió ' + veces(r.veces) : 'Todavía no se cambió'),
      r.cambios.length ? h('ul', { class: 'lista' }, r.cambios.map(c => h('li', null,
        h('div', { class: 'negrita' }, fechaHora(c.fecha) + ' · ' + c.en),
        h('div', { class: 'suave chico' }, [
          c.cargado_por, c.cantidad && c.cantidad !== '1' ? 'cantidad ' + c.cantidad : '',
          c.parte ? '📍 ' + c.parte : '', c.detalle
        ].filter(Boolean).join(' · '))))) : null,
      h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cerrar')
    ]);
  }

  function editarParte(r) {
    const parte = h('input', { type: 'text', value: r.parte || '', placeholder: 'Ej: Rodillo de entrada, motor principal', maxlength: 300 });
    abrirModal(cerrar => [
      h('h2', null, '📍 ¿De qué parte es?'),
      h('p', { class: 'suave' }, nombre(r) + '. Si va en varias partes, separalas con coma.'),
      h('label', { class: 'campo' }, h('span', null, 'Parte de la máquina'), parte),
      h('button', {
        class: 'btn', onclick: (ev) => conBoton(ev.currentTarget, async () => {
          const x = await cargar('editarParteRepuesto', { id_repuesto: r.id_repuesto, parte: parte.value });
          aviso(x.mensaje, 'ok');
          cerrar();
          recargar();
        })
      }, 'Guardar'),
      h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cancelar')
    ]);
    setTimeout(() => parte.focus(), 50);
  }

  function agregar() {
    const nombreIn = h('input', { type: 'text', placeholder: 'Ej: Rodamiento' });
    const medida = h('input', { type: 'text', placeholder: 'Ej: 6204' });
    const parte = h('input', { type: 'text', placeholder: 'Ej: Rodillo de entrada', maxlength: 300 });
    abrirModal(cerrar => [
      h('h2', null, 'Agregar repuesto a la máquina'),
      h('label', { class: 'campo' }, h('span', null, 'Repuesto'), nombreIn),
      h('label', { class: 'campo' }, h('span', null, 'Medida / especificación (opcional)'), medida),
      h('label', { class: 'campo' }, h('span', null, '¿De qué parte de la máquina? (opcional)'), parte),
      h('button', {
        class: 'btn', onclick: (ev) => conBoton(ev.currentTarget, async () => {
          const r = await cargar('agregarRepuestoCatalogo', { id_maquina: idMaquina, repuesto: nombreIn.value, medida: medida.value, parte: parte.value });
          aviso(r.mensaje, r.agregado ? 'ok' : '');
          cerrar();
          recargar();
        })
      }, 'Agregar'),
      h('button', { class: 'btn btn-secundario', onclick: cerrar }, 'Cancelar')
    ]);
    setTimeout(() => nombreIn.focus(), 50);
  }

  async function quitar(r) {
    const ok = await confirmar({ titulo: 'Quitar repuesto', texto: '¿Quitar "' + nombre(r) + '" de los repuestos de esta máquina? Los cambios ya cargados quedan en el historial.', si: 'Sí, quitar', claseSi: 'btn btn-rojo' });
    if (!ok) return;
    try {
      await cargar('quitarRepuestoCatalogo', { id_repuesto: r.id_repuesto });
      recargar();
    } catch (e) { aviso(e.message, 'error'); }
  }

  return [
    h('div', { class: 'fila' },
      h('h2', { class: 'crece' }, '🔩 Repuestos de la máquina (' + catalogo.length + ')'),
      es('admin') ? h('button', { class: 'btn-link', onclick: agregar }, '+ Agregar') : null),
    catalogo.length ? h('p', { class: 'suave chico' }, 'Tocá un repuesto para ver cada vez que se cambió.') : null,
    lista
  ];
}
