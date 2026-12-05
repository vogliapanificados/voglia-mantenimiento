/**
 * Mi cuenta: datos del usuario, cambiar mi PIN, notificaciones (encargado principal) y cerrar sesión.
 */
import { h, poner, aviso, conBoton, confirmar, dato, ROLES } from '../ui.js';
import { llamar, cargar, borrarSesion, olvidarLecturas } from '../api.js';
import { estado, es } from '../estado.js';
import { estadoEnEsteCelular, activar, apagar, probar } from '../notificaciones.js';
import { salir } from '../app.js';
import { contar } from '../cola.js';
import { LECTURAS, vaciar } from '../almacen.js';
import { instruccionesInstalacion } from '../instalar.js';

const campoPin = (placeholder) => h('input', {
  type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', placeholder,
  style: { letterSpacing: '6px', fontSize: '22px', textAlign: 'center' },
  oninput: (ev) => { ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 4); }
});

export async function pantallaCuenta(cont) {
  const u = estado.usuario;
  const actual = campoPin('PIN actual');
  const nuevo = campoPin('PIN nuevo');
  const repetir = campoPin('Repetí el PIN nuevo');

  async function cambiarPin(boton) {
    if (actual.value.length !== 4) return aviso('Escribí tu PIN actual (4 números).', 'error');
    if (nuevo.value.length !== 4) return aviso('El PIN nuevo tiene que tener 4 números.', 'error');
    if (nuevo.value !== repetir.value) return aviso('Los dos PIN nuevos no coinciden.', 'error');
    await conBoton(boton, async () => {
      const r = await cargar('cambiarMiPin', { pin_actual: actual.value, pin_nuevo: nuevo.value });
      actual.value = nuevo.value = repetir.value = '';
      aviso(r.mensaje || 'PIN cambiado.', 'ok', 6);
    });
  }

  async function cerrarSesion(boton) {
    const { pendientes } = await contar();
    const ok = await confirmar({
      titulo: 'Cerrar sesión',
      texto: (pendientes ? '⚠️ Tenés ' + pendientes + ' carga(s) sin enviar: quedan guardadas en el celular y se envían cuando vuelvas a entrar. ' : '') +
        'Para volver a entrar vas a necesitar tu PIN.',
      si: 'Cerrar sesión', claseSi: 'btn btn-rojo'
    });
    if (!ok) return;
    await conBoton(boton, async () => {
      try { await llamar('logout'); } catch (e) { /* aunque falle, se cierra en el celular */ }
      try { olvidarLecturas(); await vaciar(LECTURAS); } catch (e) { /* lo guardado para ver sin señal se borra al salir */ }
      borrarSesion();
      salir();
    });
  }

  poner(cont,
    h('div', { class: 'tarjeta' },
      dato('Nombre', u.nombre),
      dato('Rol', ROLES[u.rol] || u.rol)),

    h('h2', null, 'Cambiar mi PIN'),
    h('div', { class: 'tarjeta' },
      h('p', { class: 'suave chico' }, 'Si Juan te dio un PIN provisorio (por ejemplo 1111), cambialo por uno que solo sepas vos.'),
      h('label', { class: 'campo' }, h('span', null, 'PIN actual'), actual),
      h('label', { class: 'campo' }, h('span', null, 'PIN nuevo'), nuevo),
      h('label', { class: 'campo' }, h('span', null, 'Repetí el PIN nuevo'), repetir),
      h('button', { class: 'btn', onclick: (ev) => cambiarPin(ev.currentTarget) }, 'Cambiar PIN')),

    // Notificaciones en el celular: las recibe el encargado principal (Juan tiene Telegram)
    es('supervisor', 'admin') ? [h('h2', null, '🔔 Notificaciones'), seccionNotificaciones()] : null,

    h('h2', null, 'Instalar la app'),
    h('div', { class: 'tarjeta' }, instruccionesInstalacion()),

    h('div', { style: { height: '10px' } }),
    h('button', { class: 'btn btn-peligro', onclick: (ev) => cerrarSesion(ev.currentTarget) }, 'Cerrar sesión'));
}

/** Activar / probar / apagar las notificaciones en este celular. */
function seccionNotificaciones() {
  const caja = h('div', { class: 'tarjeta' });
  const accion = (texto, clase, fn) => h('button', {
    class: 'btn ' + clase, onclick: (ev) => conBoton(ev.currentTarget, async () => {
      const mensaje = await fn();
      aviso(mensaje, 'ok', 6);
      dibujar();
    })
  }, texto);
  const explicacion = es('supervisor')
    ? 'Te llegan al celular, aunque tengas la app cerrada: fallas, reparaciones, pedidos de repuestos y materiales, trabajos, preventivos y stock bajo. No te llegan las que cargás vos.'
    : 'Las notificaciones son para el encargado principal (a vos te llegan por Telegram). Podés activarlas acá solo para probar cómo le llegan.';
  function dibujar() {
    const e = estadoEnEsteCelular();
    const textos = {
      'activas': '✅ Activadas en este celular.',
      'apagadas': 'Apagadas en este celular.',
      'bloqueadas': '🚫 Bloqueaste las notificaciones de la app. Para activarlas: mantené apretado el ícono de la app › Información de la app › Notificaciones › Permitir. Después volvé acá.',
      'no-soportadas': 'Este celular o navegador no permite notificaciones. Instalá la app y abrila desde el ícono (en Android, con Chrome).',
      'sin-configurar': 'Todavía no están configuradas: falta un paso de Juan.'
    };
    poner(caja,
      h('p', { class: 'suave chico' }, explicacion),
      h('p', { class: 'negrita' }, textos[e]),
      e === 'apagadas' ? accion('🔔 Activar notificaciones', '', activar) : null,
      e === 'activas' ? [accion('Mandarme una de prueba', 'btn-secundario', probar), accion('Apagar en este celular', 'btn-secundario', apagar)] : null);
  }
  dibujar();
  return caja;
}
