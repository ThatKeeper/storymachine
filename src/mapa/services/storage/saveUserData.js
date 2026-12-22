// @ts-check
// src/services/storage/saveUserData.js
import { host } from '@/host';
import { session } from '@/state';

let t = 0;
/** Guarda ya lo que esté esperando. */
export function flushUserData() {
  if (!t) return;
  clearTimeout(t);
  t = 0;
  host.save(session.userData);
}
/** Guarda marcadores, ruta y etiquetas dentro del mundo (con retardo de 200 ms). */
export function saveUserData() {
  clearTimeout(t);
  t = window.setTimeout(flushUserData, 200);
}
