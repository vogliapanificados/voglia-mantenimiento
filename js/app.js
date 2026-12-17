/**
 * ============================================================
 *  Voglia Mantenimiento — app.js
 *  Arranque, navegación entre pantallas (#/ruta) y menú.
 *
 *  Organización (aprobada por Juan):
 *   🏠 Inicio (distinto por rol) · 🏭 Planta · 📋 Registro
 *   · 💵 Pedir pago (mecánico) · 📊 Indicadores (admin) · ⚙️ Más (admin)
 *   · 👤 Yo (encargado y mecánico). Mismo orden para todos.
 * ============================================================
 */
import { h, poner, cargando, aviso, quitarCargandoEncima } from './ui.js';
import { estado, es, iniciarDesdeSesion, invalidarDatos } from './estado.js';
import { MODO_PRUEBA } from './config.js';
import { iniciarCola, contar } from './cola.js';
import { marcarLecturasViejas, precargar } from './api.js';
import { cartelInstalar } from './instalar.js';
import { pantallaPendientes } from './pantallas/pendientes.js';
import { FILTROS_FALLAS_INICIALES } from './pantallas/fallas.js';
import { pantallaTrabajoElectrico } from './pantallas/electricista.js';

import { pantallaIngreso } from './pantallas/ingreso.js';
import { pantallaInicio } from './pantallas/inicio.js';
import { pantallaReportar, pantallaElegirPedido } from './pantallas/reportar.js';
import { pantallaRegistro } from './pantallas/registro.js';
import { pantallaMaquinas, pantallaMaquina } from './pantallas/maquinas.js';
import { pantallaPlanta } from './pantallas/planta.js';
import { pantallaFalla } from './pantallas/falla.js';
import { pantallaPedido, pantallaCierre, pantallaCierreExterna, pantallaPedirMateriales } from './pantallas/reparacion.js';
import { pantallaHistorial } from './pantallas/historial.js';
import { pantallaCobros } from './pantallas/cobros.js';
import { pantallaCuenta } from './pantallas/cuenta.js';
import { pantallaIndicadores } from './pantallas/indicadores.js';
import { pantallaTrabajo, pantallaPedirTrabajo, pantallaPedidoTrabajo, pantallaTerminarTrabajo, pantallaTrabajoHecho } from './pantallas/trabajos.js';
import { pantallaPreventivo, pantallaTerminarPreventivo, pantallaPlanPreventivo } from './pantallas/preventivo.js';
import { pantallaRepuestos } from './pantallas/repuestos.js';
import { pantallaStock, pantallaArticuloStock, pantallaConteoStock } from './pantallas/stock.js';
import {
  pantallaAdmin, pantallaPagos, pantallaUsuarios, pantallaAdminMaquinas, pantallaListas,
  pantallaServices, pantallaProveedores, pantallaAvisos
} from './pantallas/admin.js';

// supervisor = encargado principal (05/12/2026): entra a lo mismo que el admin (menos Pagos), solo para mirar
// mantenimiento = empleados de mantenimiento (09/12/2026): ven como el mecánico, anotan y hacen trabajos, sin montos
const TODOS = ['admin', 'encargado', 'mecanico', 'supervisor', 'mantenimiento'];
const CON_ELEC = [...TODOS, 'electricista']; // el electricista (26/11/2026) entra solo a estas
const ADMIN = ['admin'];
const VER = ['admin', 'supervisor'];
const ADMIN_MEC = ['admin', 'mecanico'];
const VER_MEC = ['admin', 'mecanico', 'supervisor'];
const TRABAJAN = ['admin', 'mecanico', 'mantenimiento', 'supervisor'];                        // hacen trabajos (Marcelo desde el 17/12/2026)
const HACEN = [...TRABAJAN, 'electricista'];   // hacen trabajos pendientes (el electricista, los de Electricidad)
const REPARAN = ['admin', 'mecanico', 'mantenimiento', 'electricista', 'supervisor']; // atienden fallas (09/12/2026; Marcelo desde el 16/12)
const STOCK = ['admin', 'supervisor', 'mecanico', 'electricista', 'mantenimiento']; // ven la sección Stock
const PIDEN = CON_ELEC; // el mecánico (05/12/2026) y el electricista (09/12/2026) también anotan pendientes

/**
 * Rutas: patrón → pantalla.
 *  roles: quién puede entrar (el backend igual controla cada acción)
 *  menu: qué ícono del menú inferior queda marcado
 *  volver: a dónde lleva la flecha "‹". 'atras' = a la pantalla de la que vino
 *          (sin volver a un formulario ya enviado).
 *  form: es un formulario (al volver "atrás" se saltea).
 */
const RUTAS = [
  { patron: /^inicio$/, titulo: 'Inicio', fn: pantallaInicio, roles: CON_ELEC, menu: 'inicio' },
  { patron: /^reportar$/, titulo: 'Reportar una falla', fn: pantallaReportar, roles: CON_ELEC, menu: 'inicio', volver: 'atras', form: true },

  { patron: /^planta$/, titulo: 'Planta', fn: pantallaPlanta, roles: CON_ELEC, menu: 'planta' },
  { patron: /^maquinas$/, titulo: 'Máquinas', fn: pantallaMaquinas, roles: CON_ELEC, menu: 'planta', volver: 'planta' },
  { patron: /^maquina\/([\w-]+)$/, titulo: 'Máquina', fn: pantallaMaquina, roles: CON_ELEC, menu: 'planta', volver: 'atras' },
  { patron: /^historial\/([\w-]+)$/, titulo: 'Historial', fn: pantallaHistorial, roles: CON_ELEC, menu: 'planta', volver: 'atras' },
  { patron: /^falla\/([\w-]+)$/, titulo: 'Cargar falla', fn: pantallaFalla, roles: CON_ELEC, menu: 'inicio', volver: 'atras', form: true },
  { patron: /^pedir-repuestos$/, titulo: 'Pedir repuestos', fn: pantallaElegirPedido, roles: ['supervisor'], menu: 'inicio', volver: 'atras' },
  { patron: /^pedido\/([\w-]+)$/, titulo: 'Pedir repuestos', fn: pantallaPedido, roles: REPARAN, menu: 'inicio', volver: 'atras', form: true },
  { patron: /^pedir-materiales$/, titulo: 'Pedir materiales', fn: pantallaPedirMateriales, roles: ['admin', 'mecanico', 'electricista', 'supervisor', 'mantenimiento'], menu: 'inicio', volver: 'atras', form: true },
  { patron: /^cierre\/([\w-]+)$/, titulo: 'Cerrar reparación', fn: pantallaCierre, roles: REPARAN, menu: 'inicio', volver: 'atras', form: true },
  { patron: /^cierre-externa\/([\w-]+)$/, titulo: 'Visita del service', fn: pantallaCierreExterna, roles: VER, menu: 'inicio', volver: 'atras', form: true },

  { patron: /^registro$/, titulo: 'Registro', fn: pantallaRegistro, roles: CON_ELEC, menu: 'registro' },
  { patron: /^preventivo\/([\w-]+)$/, titulo: 'Preventivo', fn: pantallaPreventivo, roles: [...VER_MEC, 'mantenimiento'], menu: 'registro', volver: 'atras' },
  { patron: /^terminar-preventivo\/([\w-]+)$/, titulo: 'Terminar preventivo', fn: pantallaTerminarPreventivo, roles: ADMIN_MEC, menu: 'inicio', volver: 'atras', form: true },
  { patron: /^registro\/(fallas|trabajos|preventivos|services|mios)$/, titulo: 'Registro', fn: pantallaRegistro, roles: CON_ELEC, menu: 'registro' },
  { patron: /^trabajo\/([\w-]+)$/, titulo: 'Trabajo', fn: pantallaTrabajo, roles: CON_ELEC, menu: 'registro', volver: 'atras' },
  { patron: /^pedir-trabajo$/, titulo: 'Pedir un trabajo', fn: pantallaPedirTrabajo, roles: PIDEN, menu: 'inicio', volver: 'atras', form: true },
  { patron: /^pedir-trabajo\/([\w-]+)$/, titulo: 'Pedir un trabajo', fn: pantallaPedirTrabajo, roles: PIDEN, menu: 'inicio', volver: 'atras', form: true },
  { patron: /^pedido-trabajo\/([\w-]+)$/, titulo: 'Pedir repuestos', fn: pantallaPedidoTrabajo, roles: HACEN, menu: 'inicio', volver: 'atras', form: true },
  { patron: /^terminar-trabajo\/([\w-]+)$/, titulo: 'Terminar trabajo', fn: pantallaTerminarTrabajo, roles: HACEN, menu: 'inicio', volver: 'atras', form: true },
  { patron: /^trabajo-hecho$/, titulo: 'Cargar un trabajo hecho', fn: pantallaTrabajoHecho, roles: TRABAJAN, menu: 'inicio', volver: 'atras', form: true },
  { patron: /^trabajo-hecho\/([\w-]+)$/, titulo: 'Cargar un trabajo hecho', fn: pantallaTrabajoHecho, roles: TRABAJAN, menu: 'inicio', volver: 'atras', form: true },
  // Sección Stock (09/12/2026): botón propio en el menú
  { patron: /^stock$/, titulo: 'Stock', fn: pantallaStock, roles: STOCK, menu: 'stock' },
  { patron: /^stock\/conteo$/, titulo: 'Conteo de inventario', fn: pantallaConteoStock, roles: VER, menu: 'stock', volver: 'stock', form: true },
  { patron: /^stock\/([\w-]+)$/, titulo: 'Stock', fn: pantallaArticuloStock, roles: STOCK, menu: 'stock', volver: 'atras' },

  { patron: /^cobros$/, titulo: 'Pedir pago', fn: pantallaCobros, roles: ['mecanico'], menu: 'cobros' },
  { patron: /^tablero$/, titulo: 'Indicadores', fn: pantallaIndicadores, roles: VER, menu: 'tablero' },
  { patron: /^cuenta$/, titulo: 'Mi cuenta', fn: pantallaCuenta, roles: CON_ELEC, menu: 'cuenta', volverAdmin: 'mas' },
  { patron: /^trabajo-electrico$/, titulo: 'Cargar un trabajo', fn: pantallaTrabajoElectrico, roles: ['electricista'], menu: 'inicio', volver: 'atras' },
  { patron: /^trabajo-electrico\/([\w-]+)$/, titulo: 'Cargar un trabajo', fn: pantallaTrabajoElectrico, roles: ['electricista'], menu: 'inicio', volver: 'atras', form: true },
  { patron: /^pendientes$/, titulo: 'Cargas guardadas', fn: pantallaPendientes, roles: CON_ELEC, menu: 'inicio', volver: 'atras' },

  { patron: /^mas$/, titulo: 'Más', fn: pantallaAdmin, roles: VER, menu: 'mas' },
  { patron: /^admin\/pagos$/, titulo: 'Pagos', fn: pantallaPagos, roles: ADMIN, menu: 'mas', volver: 'atras' },
  { patron: /^admin\/usuarios$/, titulo: 'Usuarios', fn: pantallaUsuarios, roles: VER, menu: 'mas', volver: 'mas' },
  { patron: /^admin\/maquinas$/, titulo: 'Máquinas (alta y baja)', fn: pantallaAdminMaquinas, roles: VER, menu: 'mas', volver: 'mas' },
  { patron: /^admin\/preventivo$/, titulo: 'Plan preventivo', fn: pantallaPlanPreventivo, roles: VER, menu: 'mas', volver: 'atras' },
  { patron: /^admin\/repuestos$/, titulo: 'Repuestos', fn: pantallaRepuestos, roles: VER, menu: 'mas', volver: 'mas' },
  { patron: /^admin\/repuestos\/(pedidos|stock|usados|catalogo|sugeridos)$/, titulo: 'Repuestos', fn: pantallaRepuestos, roles: VER, menu: 'mas', volver: 'mas' },
  { patron: /^admin\/listas$/, titulo: 'Listas', fn: pantallaListas, roles: VER, menu: 'mas', volver: 'mas' },
  { patron: /^admin\/services$/, titulo: 'Services técnicos', fn: pantallaServices, roles: VER, menu: 'mas', volver: 'mas' },
  { patron: /^admin\/proveedores$/, titulo: 'Proveedores', fn: pantallaProveedores, roles: VER, menu: 'mas', volver: 'mas' },
  { patron: /^admin\/avisos$/, titulo: 'Avisos automáticos', fn: pantallaAvisos, roles: VER, menu: 'mas', volver: 'mas' }
];

/** Direcciones viejas → nuevas (por si quedó algún enlace guardado). */
const REDIRECCIONES = {
  'tareas': 'inicio', 'fallas': 'registro/fallas', 'trabajos': 'registro/trabajos',
  'admin': 'mas', 'admin/visitas': 'registro/services', 'total': 'cobros',
  'registro/stock': 'stock', 'admin/repuestos/stock': 'stock' // el stock pasó a tener su botón en el menú (09/12/2026)
};

/** Pantalla de inicio (la misma ruta para todos: cada rol ve su Inicio). */
export function rutaInicio() {
  return 'inicio';
}

/** Menú inferior: mismo orden para todos; cada rol ve lo suyo. */
function itemsMenu() {
  const items = [
    { clave: 'inicio', icono: '🏠', texto: 'Inicio' },
    { clave: 'planta', icono: '🏭', texto: 'Planta' },
    { clave: 'registro', icono: '📋', texto: 'Registro' }
  ];
  if (es(...STOCK)) items.push({ clave: 'stock', icono: '📦', texto: 'Stock' });
  if (es('mecanico')) items.push({ clave: 'cobros', icono: '💵', texto: 'Pedir pago' });
  if (es('admin', 'supervisor')) {
    items.push({ clave: 'tablero', icono: '📊', texto: 'Indicadores' });
    items.push({ clave: 'mas', icono: '⚙️', texto: 'Más' });
  } else {
    items.push({ clave: 'cuenta', icono: '👤', texto: 'Yo' });
  }
  return items;
}

// ---------- Navegación ----------

const app = document.getElementById('app');
const barra = document.getElementById('barra');
const titulo = document.getElementById('titulo');
const btnVolver = document.getElementById('btn-volver');
const menu = document.getElementById('menu');

// Pantallas visitadas (para que "‹" vuelva a la anterior sin pasar por formularios ya enviados)
const pila = [];
let rutaVolver = null;

function anotarEnPila(ruta) {
  if (pila[pila.length - 1] === ruta) return;
  if (pila[pila.length - 2] === ruta) { pila.pop(); return; } // el usuario volvió con el botón del celular
  pila.push(ruta);
  if (pila.length > 40) pila.shift();
}

function esFormulario(ruta) {
  const def = RUTAS.find(r => r.patron.test(ruta));
  return !!(def && def.form);
}

/** Pantalla anterior a la actual que no sea un formulario. */
function pantallaAnterior() {
  for (let i = pila.length - 2; i >= 0; i--) {
    if (!esFormulario(pila[i]) && pila[i] !== pila[pila.length - 1]) return { ruta: pila[i], indice: i };
  }
  return null;
}

btnVolver.addEventListener('click', () => {
  if (!rutaVolver) return;
  if (rutaVolver === 'atras') {
    const ant = pantallaAnterior();
    if (ant) { pila.length = ant.indice; ir(ant.ruta); } else ir(rutaInicio());
    return;
  }
  ir(rutaVolver);
});

/** Navega a una ruta (sin el "#/"). */
export function ir(ruta) {
  const destino = '#/' + ruta;
  if (location.hash === destino) mostrar();
  else location.hash = destino;
}

/** Cambia el título de la barra (lo usan las pantallas cuando ya cargaron el nombre). */
export function ponerTitulo(texto) {
  titulo.textContent = texto;
  document.title = texto + ' · Voglia Mantenimiento';
}

let turno = 0; // evita que una pantalla vieja dibuje encima de una nueva

/**
 * Dibuja la pantalla de la ruta actual.
 * silencioso = true: redibuja la MISMA pantalla con datos nuevos, sin "cargando",
 * sin volver arriba y sin cerrar nada (llegaron datos actualizados del servidor).
 */
async function mostrar(silencioso = false) {
  const miTurno = ++turno;
  if (!silencioso) document.getElementById('modal').classList.add('oculto');

  // Sin sesión → pantalla de ingreso
  if (!estado.usuario) {
    barra.classList.add('oculto');
    menu.classList.add('oculto');
    app.classList.add('sin-menu');
    pila.length = 0;
    poner(app, cargando());
    await pantallaIngreso(app, () => { location.hash = '#/' + rutaInicio(); mostrar(); precargarPantallas(); });
    return;
  }

  let ruta = location.hash.replace(/^#\/?/, '') || rutaInicio();
  if (REDIRECCIONES[ruta]) { location.replace('#/' + REDIRECCIONES[ruta]); return; }
  let def = null, params = [];
  for (const r of RUTAS) {
    const m = ruta.match(r.patron);
    if (m) { def = r; params = m.slice(1); break; }
  }
  if (!def || !es(...def.roles)) { ir(rutaInicio()); return; }
  anotarEnPila(ruta);

  // Barra superior y menú
  barra.classList.remove('oculto');
  ponerTitulo(def.titulo);
  rutaVolver = def.volver || (es('admin', 'supervisor') && def.volverAdmin) || null;
  btnVolver.classList.toggle('oculto', !rutaVolver);
  dibujarMenu(es('admin', 'supervisor') && def.menu === 'cuenta' ? 'mas' : def.menu);
  app.classList.remove('sin-menu');
  const scroll = window.scrollY;
  if (!silencioso) {
    window.scrollTo(0, 0);
    poner(app, cargando());
  }
  try {
    const contenedor = h('div');
    await def.fn(contenedor, params);
    if (ruta === 'inicio') { const c = cartelInstalar(); if (c) contenedor.prepend(c); }
    if (miTurno === turno) {
      poner(app, contenedor);
      if (silencioso) window.scrollTo(0, scroll);
      quitarCargandoEncima(); // el "Cargando…" de tocar una máquina del plano
    }
  } catch (e) {
    if (miTurno !== turno) return;
    quitarCargandoEncima();
    if (silencioso) return; // si falla un redibujo silencioso, queda lo que se veía
    if (e && e.codigo === 'SIN_SESION') return; // lo maneja el evento sesion-vencida
    poner(app,
      h('div', { class: 'vacio' },
        h('p', null, e && e.message ? e.message : 'No se pudo cargar la pantalla.'),
        h('button', { class: 'btn', onclick: () => mostrar() }, 'Reintentar'),
        h('button', { class: 'btn btn-secundario', onclick: () => ir(rutaInicio()) }, 'Ir al inicio')));
  }
}

function dibujarMenu(activo) {
  menu.classList.remove('oculto');
  const items = itemsMenu();
  menu.classList.toggle('seis', items.length >= 6); // 6 botones: letra un poco más chica
  poner(menu, items.map(it =>
    h('a', { href: '#/' + it.clave, class: it.clave === activo ? 'activo' : '' },
      h('span', { class: 'icono' }, it.icono), h('span', null, it.texto))));
}

// ---------- Sesión vencida o cerrada ----------

window.addEventListener('sesion-vencida', (ev) => {
  estado.usuario = null;
  estado.datos = null;
  aviso(ev.detail || 'Tu sesión venció. Ingresá de nuevo.', 'error', 6);
  mostrar();
});

export function salir() {
  estado.usuario = null;
  estado.datos = null;
  location.hash = '#/inicio';
  mostrar();
}

// ---------- Franja de estado: sin conexión / cargas sin enviar / con problema ----------

const franja = document.getElementById('franja');
let sinConexion = false;     // el último pedido al servidor falló por falta de señal
let mostrandoGuardado = null; // fecha de los datos guardados que se están viendo (o null)

async function dibujarFranja() {
  if (!estado.usuario) { franja.classList.add('oculto'); return; }
  let n = { pendientes: 0, problemas: 0 };
  try { n = await contar(); } catch (e) { /* sin almacenamiento: no se muestra nada */ }
  const sinRed = navigator.onLine === false || sinConexion;
  const partes = [];
  if (sinRed) {
    const hora = mostrandoGuardado ? new Date(mostrandoGuardado).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '';
    partes.push(h('span', { class: 'franja-item' }, '📵 Sin conexión' + (hora ? ' · datos del ' + hora : '')));
  }
  if (n.pendientes) partes.push(h('a', { href: '#/pendientes', class: 'franja-item' }, '⏳ ' + n.pendientes + (n.pendientes === 1 ? ' carga sin enviar' : ' cargas sin enviar')));
  if (n.problemas) partes.push(h('a', { href: '#/pendientes', class: 'franja-item franja-problema' }, '⚠️ ' + n.problemas + (n.problemas === 1 ? ' carga con problema' : ' cargas con problema')));
  franja.classList.toggle('oculto', !partes.length);
  franja.classList.toggle('franja-roja', !!n.problemas);
  poner(franja, partes);
}

window.addEventListener('conexion', (ev) => {
  sinConexion = ev.detail.sinConexion;
  if (!sinConexion) mostrandoGuardado = null;
  else if (ev.detail.desde) mostrandoGuardado = ev.detail.desde;
  dibujarFranja();
});
window.addEventListener('cola-cambio', dibujarFranja);
window.addEventListener('online', dibujarFranja);
window.addEventListener('offline', dibujarFranja);
// ---------- Actualizaciones por detrás ----------

/** ¿Se puede redibujar la pantalla sin molestar? (no hay ventana abierta, no es un formulario, no está escribiendo) */
function sePuedeRedibujar() {
  if (!estado.usuario || document.querySelector('#modal:not(.oculto)')) return false;
  if (esFormulario(location.hash.replace(/^#\/?/, ''))) return false;
  const activo = document.activeElement;
  return !(activo && app.contains(activo) && /^(INPUT|TEXTAREA|SELECT)$/.test(activo.tagName));
}
let redibujoPendiente = null;
function redibujarSilencioso() {
  clearTimeout(redibujoPendiente);
  redibujoPendiente = setTimeout(() => { if (sePuedeRedibujar()) mostrar(true); }, 250);
}

// Llegaron datos más nuevos que los que se están viendo
window.addEventListener('datos-nuevos', redibujarSilencioso);
// Rayita animada debajo de la barra mientras se actualiza por detrás
window.addEventListener('actualizando', (ev) => barra.classList.toggle('actualizando', ev.detail));

// Una carga llegó a la planilla: se muestra la respuesta del sistema
window.addEventListener('carga-enviada', (ev) => {
  if (ev.detail.mensaje) aviso('✅ ' + ev.detail.mensaje, 'ok', 5);
});
// El sistema rechazó una carga: queda en "Cargas con problema"
window.addEventListener('carga-rechazada', (ev) => {
  aviso('⚠️ No se pudo cargar "' + ev.detail.descripcion + '": ' + ev.detail.error + ' (está en "Cargas con problema", arriba).', 'error', 12);
  redibujarSilencioso();
});
// Cuando la cola termina de enviar, se actualiza lo que se está viendo
window.addEventListener('cola-enviada', (ev) => {
  invalidarDatos();
  marcarLecturasViejas();
  const g = ev.detail.guardadas;
  if (g) aviso('✅ Se enviaron ' + g + (g === 1 ? ' carga guardada.' : ' cargas guardadas.'), 'ok', 5);
  redibujarSilencioso();
});
// Con señal, lo que tarda más de unos segundos en enviarse aparece en la franja
setInterval(() => { if (estado.usuario) dibujarFranja(); }, 10000);

// ---------- Service worker (abre la app sin señal) ----------

if ('serviceWorker' in navigator && !MODO_PRUEBA) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('No se pudo registrar el service worker', e));
  });
  // Cuando hay una versión nueva de la app, se recarga una sola vez para usarla
  // (si la persona está completando un formulario, espera a que salga de él)
  let versionNueva = false;
  const recargarSiSePuede = () => {
    if (versionNueva && !esFormulario(location.hash.replace(/^#\/?/, ''))) { versionNueva = false; location.reload(); }
  };
  const habiaVersion = !!navigator.serviceWorker.controller; // la primera instalación no recarga
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaVersion) return;
    versionNueva = true;
    recargarSiSePuede();
  });
  window.addEventListener('hashchange', recargarSiSePuede);
}

// ---------- Precarga de las pantallas principales ----------
// Apenas se entra (y cada vez que se vuelve a la app), se traen por detrás las lecturas
// de las pantallas del menú, así después se abren sin esperar (decidido con Juan, 05/12/2026).
function lecturasPrincipales() {
  const lista = [['datosIniciales', {}], ['inicio', {}]];
  if (es('electricista')) return lista.concat([['misTrabajosElectricos', {}], ['listarStock', {}],
    ['listarFallas', { ...FILTROS_FALLAS_INICIALES }], ['listarTrabajos', { estado: 'activos' }]]);
  lista.push(['listarFallas', { ...FILTROS_FALLAS_INICIALES }], ['listarTrabajos', { estado: 'activos' }]);
  if (es(...STOCK)) lista.push(['listarStock', {}]);
  if (es('admin', 'mecanico', 'supervisor', 'mantenimiento')) lista.push(['listarPreventivos', {}]);
  if (es('mecanico')) lista.push(['misCobros', {}]);
  return lista;
}
function precargarPantallas() {
  if (estado.usuario && navigator.onLine !== false) setTimeout(() => precargar(lecturasPrincipales()), 1500);
  // Encargado principal: una vez por día se revisa que la dirección de notificaciones siga igual
  if (es('supervisor', 'admin') && navigator.onLine !== false) setTimeout(() => import('./notificaciones.js').then(n => n.revisarToken()), 4000);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') precargarPantallas(); });
window.addEventListener('online', precargarPantallas);

// ---------- Arranque ----------

window.addEventListener('hashchange', mostrar);
window.addEventListener('hashchange', dibujarFranja);
// Al volver a la app (por ejemplo, después de usar otra), el Inicio se actualiza solo
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && estado.usuario && (location.hash === '#/inicio' || location.hash === '')) mostrar();
});
iniciarDesdeSesion();
if (MODO_PRUEBA) console.info('Voglia Mantenimiento: modo prueba (backend simulado en /api)');
iniciarCola();
mostrar();
dibujarFranja();
precargarPantallas();
