/**
 * ============================================================
 *  Voglia Mantenimiento — notificaciones.js
 *  Notificaciones en el celular con Firebase Cloud Messaging (05/12/2026).
 *
 *  Las recibe el encargado principal (Marcelo): fallas, reparaciones,
 *  pedidos y trabajos, preventivo y stock bajo (nunca montos). Los
 *  Telegram siguen yendo solo a Juan.
 *
 *  - "Mi cuenta" › Activar: el celular pide permiso, Firebase le da una
 *    dirección (token) y se la mandamos al backend (guardarDispositivo).
 *  - La notificación la muestra el service worker (sw.js, evento "push"),
 *    así llega aunque la app esté cerrada.
 *  - La librería de Firebase se baja solo cuando hace falta (no pesa en
 *    el arranque de la app ni para los otros usuarios).
 * ============================================================
 */
import { FIREBASE } from './config.js';
import { cargar } from './api.js';

const VERSION_FIREBASE = '10.12.2';
const CLAVE_TOKEN = 'voglia_push_token';
const CLAVE_REVISADO = 'voglia_push_revisado';

/** ¿Este celular/navegador puede recibir notificaciones? */
export function soportadas() {
  return 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
}

/** ¿Ya está configurado Firebase en la app (config.js)? */
export function configuradas() {
  return !!(FIREBASE && FIREBASE.apiKey && FIREBASE.vapidKey);
}

/** Estado en este celular: 'activas' | 'apagadas' | 'bloqueadas' | 'no-soportadas' | 'sin-configurar' */
export function estadoEnEsteCelular() {
  if (!configuradas()) return 'sin-configurar';
  if (!soportadas()) return 'no-soportadas';
  if (Notification.permission === 'denied') return 'bloqueadas';
  return Notification.permission === 'granted' && localStorage.getItem(CLAVE_TOKEN) ? 'activas' : 'apagadas';
}

async function mensajeria() {
  const app = await import(`https://www.gstatic.com/firebasejs/${VERSION_FIREBASE}/firebase-app.js`);
  const msg = await import(`https://www.gstatic.com/firebasejs/${VERSION_FIREBASE}/firebase-messaging.js`);
  if (!(await msg.isSupported())) throw new Error('Este navegador no permite notificaciones. Abrí la app instalada (desde el ícono) en Chrome.');
  const existente = app.getApps().find(a => a.name === '[DEFAULT]');
  const firebase = existente || app.initializeApp({
    apiKey: FIREBASE.apiKey, authDomain: FIREBASE.authDomain, projectId: FIREBASE.projectId,
    messagingSenderId: FIREBASE.messagingSenderId, appId: FIREBASE.appId
  });
  return { msg, mensajes: msg.getMessaging(firebase) };
}

/** Pide la dirección de este celular a Firebase (con el service worker de la app). */
async function pedirToken() {
  const { msg, mensajes } = await mensajeria();
  const registro = await navigator.serviceWorker.ready;
  return msg.getToken(mensajes, { vapidKey: FIREBASE.vapidKey, serviceWorkerRegistration: registro });
}

function descripcionCelular() {
  const ua = navigator.userAgent;
  const m = ua.match(/Android [\d.]+; ([^;)]+)/);
  return (m ? 'Android · ' + m[1].trim() : /iPhone|iPad/.test(ua) ? 'iPhone' : 'Otro') .slice(0, 120);
}

/** Activa las notificaciones en este celular. Devuelve el mensaje para mostrar. */
export async function activar() {
  if (!configuradas()) throw new Error('Las notificaciones todavía no están configuradas (falta un paso de Juan).');
  if (!soportadas()) throw new Error('Este celular no permite notificaciones desde la web. Instalá la app y abrila desde el ícono.');
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    throw new Error(permiso === 'denied'
      ? 'Bloqueaste las notificaciones. Para activarlas: mantené apretado el ícono de la app › Información de la app › Notificaciones › Permitir.'
      : 'Para recibir avisos tenés que tocar "Permitir".');
  }
  const token = await pedirToken();
  if (!token) throw new Error('Firebase no devolvió la dirección del celular. Probá de nuevo en un rato.');
  const r = await cargar('guardarDispositivo', { token, descripcion: descripcionCelular() });
  localStorage.setItem(CLAVE_TOKEN, token);
  localStorage.setItem(CLAVE_REVISADO, String(Date.now()));
  return r.mensaje || 'Notificaciones activadas.';
}

/** Apaga las notificaciones en este celular. */
export async function apagar() {
  const token = localStorage.getItem(CLAVE_TOKEN);
  if (token) {
    await cargar('quitarDispositivo', { token });
    try { const { msg, mensajes } = await mensajeria(); await msg.deleteToken(mensajes); } catch (e) { /* ya no importa */ }
  }
  localStorage.removeItem(CLAVE_TOKEN);
  return 'Listo: ya no te llegan notificaciones en este celular.';
}

/** Manda una notificación de prueba a este usuario. */
export async function probar() {
  const r = await cargar('probarNotificacion', {}); // directo al servidor (no una lectura guardada)
  return r.mensaje;
}

/**
 * Una vez por día (al abrir la app con señal): si Firebase le cambió la dirección
 * al celular, se le avisa al backend. Silencioso: si falla, no molesta.
 */
export async function revisarToken() {
  try {
    if (estadoEnEsteCelular() !== 'activas') return;
    const ultima = Number(localStorage.getItem(CLAVE_REVISADO) || 0);
    if (Date.now() - ultima < 24 * 3600 * 1000) return;
    const token = await pedirToken();
    localStorage.setItem(CLAVE_REVISADO, String(Date.now()));
    if (token && token !== localStorage.getItem(CLAVE_TOKEN)) {
      await cargar('guardarDispositivo', { token, descripcion: descripcionCelular() });
      localStorage.setItem(CLAVE_TOKEN, token);
    }
  } catch (e) { /* se reintenta otro día */ }
}
