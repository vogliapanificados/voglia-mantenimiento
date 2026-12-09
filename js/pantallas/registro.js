/**
 * Registro: todo lo que pasó, en un solo lugar, con pestañas:
 *  Fallas · Trabajos · Preventivos · Services (solo admin y encargado principal).
 *  El Stock tiene su propio botón en el menú (09/12/2026).
 * Cada pestaña reutiliza su pantalla de lista.
 */
import { h, poner } from '../ui.js';
import { es } from '../estado.js';
import { ir } from '../app.js';
import { pantallaFallas } from './fallas.js';
import { pantallaTrabajos } from './trabajos.js';
import { pantallaVisitas } from './admin.js';
import { pantallaPreventivos } from './preventivo.js';
import { pantallaMisTrabajos } from './electricista.js';

const CLAVE_PESTANA = 'voglia_registro_pestana';

function pestanas() {
  // Electricista (09/12/2026): fallas eléctricas, trabajos de Electricidad y sus trabajos (sin valor)
  if (es('electricista')) return [
    { clave: 'fallas', texto: '⚡ Fallas', fn: pantallaFallas },
    { clave: 'trabajos', texto: '🛠️ Trabajos', fn: pantallaTrabajos },
    { clave: 'mios', texto: '📋 Mis trabajos', fn: pantallaMisTrabajos }
  ];
  const lista = [
    { clave: 'fallas', texto: '⚠️ Fallas', fn: pantallaFallas },
    { clave: 'trabajos', texto: '🛠️ Trabajos', fn: pantallaTrabajos }
  ];
  if (es('admin', 'mecanico', 'supervisor', 'mantenimiento')) lista.push({ clave: 'preventivos', texto: '🔵 Preventivos', fn: pantallaPreventivos });
  if (es('admin', 'supervisor')) lista.push({ clave: 'services', texto: '🧾 Services', fn: pantallaVisitas });
  return lista;
}

export async function pantallaRegistro(cont, [pedida]) {
  const lista = pestanas();
  let clave = pedida || sessionStorage.getItem(CLAVE_PESTANA) || 'fallas';
  if (!lista.some(p => p.clave === clave)) clave = 'fallas';
  sessionStorage.setItem(CLAVE_PESTANA, clave);
  const actual = lista.find(p => p.clave === clave);

  const contenido = h('div');
  await actual.fn(contenido, []);
  poner(cont,
    h('div', { class: 'pestanas' }, lista.map(p =>
      h('button', { class: 'pestana' + (p.clave === clave ? ' elegida' : ''), onclick: () => ir('registro/' + p.clave) }, p.texto))),
    contenido);
}
