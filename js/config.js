/**
 * ============================================================
 *  Voglia Mantenimiento — config.js
 *  Dirección del backend (Web App de Apps Script).
 *
 *  Esta URL NO es un secreto: el backend pide el PIN / token
 *  en cada acción y controla el rol. Los secretos de verdad
 *  (webhook de n8n, clave de los PINs) están en Apps Script.
 * ============================================================
 */

// URL de la implementación del Web App (termina en /exec)
const URL_PRODUCCION = 'https://script.google.com/macros/s/AKfycbzbB_a1SaOvj_yfKl9yDiqHg8di-h5YI_RhAXXH5dTa8Aq49IIO_DdTNdEZVDXDtxAA/exec';

// Si la app se abre desde la compu con el servidor de prueba
// (pruebas/frontend/servidor_local.js), usa el backend simulado.
const ES_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

export const API_URL = ES_LOCAL ? '/api' : URL_PRODUCCION;
export const MODO_PRUEBA = ES_LOCAL;

// Notificaciones en el celular (Firebase Cloud Messaging, 05/12/2026).
// Estos datos NO son secretos: identifican el proyecto de Firebase y Google los publica
// en cualquier app web. Lo secreto (la cuenta de servicio que usa el backend para mandar)
// está en Apps Script (menú Voglia › Configurar notificaciones). null = todavía sin configurar.
export const FIREBASE = null;
