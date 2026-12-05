/**
 * ============================================================
 *  Voglia Mantenimiento — pantallas/cobros.js
 *  "Pedir pago" del mecánico (05/12/2026, reemplaza al total diario).
 *
 *  Pensada para Ariel (externo, 50 años): pocos pasos y grandes.
 *   1) Tocá los trabajos que querés cobrar (reparaciones cerradas,
 *      trabajos terminados y preventivos hechos por él, sin cobrar).
 *   2) Escribí el total.
 *   3) "Pedir pago" → Telegram a Juan.
 *  Abajo: sus pedidos con fecha, cantidad de trabajos y estado
 *  (Pendiente / Pagado en parte / Pagado), SIN montos.
 *
 *  PRIVACIDAD: el backend nunca le devuelve montos al mecánico; la
 *  app tampoco guarda el total que escribió después de enviarlo.
 * ============================================================
 */
import { h, poner, vacio, aviso, conBoton, confirmar, pesos, leerMonto, fecha } from '../ui.js';
import { llamar, cargar } from '../api.js';
import { invalidarDatos } from '../estado.js';
import { ir } from '../app.js';

const ICONO = { reparacion: '🔧', trabajo: '🛠️', preventivo: '🔵' };
const CLASE_ESTADO = { 'Pendiente': 'prio-1', 'Pagado en parte': 'est-reparacion', 'Pagado': 'est-ok', 'Enviando…': 'inactiva' };

// Lo que va eligiendo y escribiendo se recuerda (solo en memoria) por si la pantalla se
// redibuja sola con datos nuevos mientras la está usando. Se borra al enviar el pedido.
const borrador = { elegidos: new Set(), monto: '', observacion: '' };

export async function pantallaCobros(cont) {
  const d = await llamar('misCobros');
  const libres = d.libres || [];
  const clave = (t) => t.tipo + '|' + t.id;
  const elegidos = borrador.elegidos;
  // Si algún trabajo elegido ya no está (lo pidió desde otro lado), se saca
  [...elegidos].forEach(k => { if (!libres.some(t => clave(t) === k)) elegidos.delete(k); });

  // ---------- 1) Trabajos para cobrar ----------
  const cajaLista = h('div');
  const contador = h('p', { class: 'negrita', style: { margin: '6px 0 10px' } });
  const dibujarLista = () => {
    contador.textContent = elegidos.size
      ? '✅ ' + (elegidos.size === 1 ? '1 trabajo elegido' : elegidos.size + ' trabajos elegidos')
      : 'Tocá los trabajos que querés cobrar';
    poner(cajaLista, libres.map((t) => {
      const si = elegidos.has(clave(t));
      return h('div', {
        class: 'tarjeta tarjeta-tocable cobro-item' + (si ? ' elegido' : ''), role: 'button',
        onclick: () => { si ? elegidos.delete(clave(t)) : elegidos.add(clave(t)); dibujarLista(); }
      },
        h('div', { class: 'fila' },
          h('span', { class: 'cobro-tilde' }, si ? '✅' : '⬜'),
          h('span', { class: 'negrita crece' }, ICONO[t.tipo] + ' ' + (t.maquina || 'Sin máquina')),
          h('span', { class: 'suave chico' }, t.fecha ? fecha(t.fecha) : '')),
        h('div', { class: 'maquina-detalle' }, t.tipo_texto + (t.detalle ? ': ' + t.detalle : '')));
    }));
  };

  // ---------- 2) Total ----------
  const monto = h('input', {
    type: 'text', inputmode: 'numeric', placeholder: '$ 0', autocomplete: 'off',
    style: { fontSize: '28px', fontWeight: '700', textAlign: 'center' },
    value: borrador.monto,
    oninput: (ev) => {
      // Puntos de miles mientras escribe: 45000 → 45.000
      const n = leerMonto(ev.target.value);
      ev.target.value = isNaN(n) ? '' : n.toLocaleString('es-AR', { maximumFractionDigits: 2 });
      borrador.monto = ev.target.value;
    }
  });
  const observacion = h('textarea', { placeholder: 'Observación (opcional)', maxlength: 500, style: { minHeight: '70px' },
    oninput: (ev) => { borrador.observacion = ev.target.value; } });
  observacion.value = borrador.observacion;

  async function enviar(boton) {
    if (!elegidos.size) return aviso('Primero tocá los trabajos que querés cobrar.', 'error');
    const total = leerMonto(monto.value);
    if (isNaN(total) || total <= 0) return aviso('Escribí el total que pedís.', 'error');
    const lista = libres.filter(t => elegidos.has(clave(t)));
    const ok = await confirmar({
      titulo: 'Pedir pago',
      texto: h('div', null,
        h('p', { style: { fontSize: '26px', fontWeight: '700', textAlign: 'center', margin: '4px 0' } }, pesos(total)),
        h('p', { class: 'centro' }, 'por ' + (lista.length === 1 ? '1 trabajo' : lista.length + ' trabajos')),
        h('p', { class: 'suave chico' }, 'Revisalo bien: después de enviarlo no vas a ver el importe. Si te equivocaste, avisale a Juan.')),
      si: 'Sí, pedir pago', claseSi: 'btn btn-verde'
    });
    if (!ok) return;
    await conBoton(boton, async () => {
      const r = await cargar('pedirPago', {
        trabajos: lista.map(t => ({ tipo: t.tipo, id: t.id })), total, observacion: observacion.value.trim()
      });
      monto.value = ''; // el importe no queda en pantalla ni en memoria
      Object.assign(borrador, { monto: '', observacion: '' });
      borrador.elegidos.clear();
      aviso(r.mensaje || 'Pedido enviado. Juan ya está avisado.', 'ok', 6);
      invalidarDatos();
      ir('cobros');
    });
  }

  // ---------- Mis pedidos (sin montos) ----------
  const pedidos = (d.pedidos || []).map((p) => {
    const detalle = h('div', { class: 'oculto', style: { marginTop: '8px' } },
      (p.trabajos || []).map(t => h('div', { class: 'chico' }, '• ' + (t.maquina || '') + (t.detalle ? ' — ' + t.detalle : ''))),
      p.observacion ? h('p', { class: 'suave chico' }, '📝 ' + p.observacion) : null);
    return h('div', { class: 'tarjeta tarjeta-tocable', role: 'button', onclick: () => detalle.classList.toggle('oculto') },
      h('div', { class: 'fila' },
        h('span', { class: 'negrita crece' }, fecha(p.fecha)),
        h('span', { class: 'etiqueta ' + (CLASE_ESTADO[p.estado] || '') }, p.estado)),
      h('div', { class: 'suave chico' }, (p.cant_trabajos === 1 ? '1 trabajo' : p.cant_trabajos + ' trabajos') + ' · tocá para ver'),
      detalle);
  });

  if (!libres.length) {
    poner(cont,
      h('div', { class: 'tarjeta centro' },
        h('p', { class: 'negrita' }, 'No tenés trabajos para cobrar.'),
        h('p', { class: 'suave chico' }, 'Cuando cerrás una reparación, terminás un trabajo o hacés un preventivo, aparece acá para pedir el pago.')),
      pedidos.length ? [h('h2', null, 'Mis pedidos'), pedidos] : null);
    return;
  }

  dibujarLista();
  poner(cont,
    h('h2', null, '1. Elegí los trabajos'),
    libres.length > 1 ? h('button', {
      class: 'btn-link', onclick: () => {
        if (elegidos.size === libres.length) elegidos.clear(); else libres.forEach(t => elegidos.add(clave(t)));
        dibujarLista();
      }
    }, 'Elegir todos / ninguno') : null,
    contador, cajaLista,
    h('h2', null, '2. ¿Cuánto es el total?'),
    h('label', { class: 'campo' }, h('span', null, 'Total por los trabajos elegidos ($)'), monto),
    h('label', { class: 'campo' }, h('span', null, 'Observación'), observacion),
    h('button', { class: 'btn btn-verde', onclick: (ev) => enviar(ev.currentTarget) }, '💵 Pedir pago'),
    pedidos.length ? [h('h2', null, 'Mis pedidos'), pedidos] : null);
}
