// src/mapa/index.js — el Mapa del Mundo Conocido, montado dentro de la aplicación.
// Procede de ThatKeeper/DnD-tools (carpeta Mapa). Arranca una vez y se vuelve a poner en la página al regresar.
import markup from './markup.html?raw';
import { startApp } from '@/bootstrap';
import { clearHistory } from '@/features/history';
import { getLabelById } from '@/features/labels';
import { flyTo } from '@/features/navigation';
import { host, labelOf, pushPlaces, syncPlaces } from '@/host';
import { flushUserData, loadUserData } from '@/services/storage';
import { loop, session, viewport } from '@/state';
import { renderCategoryList, renderMarkerList, renderRouteList } from '@/ui/lists';
import { requestRedraw } from '@/ui/loop';
import { setTool } from '@/ui/panels';
import { on, root } from '@/utils';

let started = false, last = '';
const waiting = [];
document.addEventListener('visibilitychange', () => { if (document.hidden) flushUserData(); });

/** Pone el mapa en `box` con los datos del mundo. Devuelve cómo quitarlo. */
export function mount(box, { data, places, save, onPlaces, onTap, onPlace }) {
  Object.assign(host, { onPlaces, onTap, onPlace, save: (d) => { last = JSON.stringify(d); save(d); } });
  box.append(root);
  const text = JSON.stringify(data);
  if (!started) {
    started = true;
    last = text;
    host.data = data;
    host.ready = () => waiting.splice(0).forEach((f) => f());
    root.innerHTML = markup;
    startApp();
    on('userdata:changed', pushPlaces);
  } else if (text !== last) {
    // Se abrió otro mundo o una copia: lo del mapa va con él.
    last = text;
    host.data = data;
    loadUserData();
    clearHistory();
    renderMarkerList();
    renderCategoryList();
    renderRouteList();
  }
  setPlaces(places);
  return () => { flushUserData(); setTool(null); host.placing = null; root.remove(); };
}
export function setPlaces(places) { if (syncPlaces(places)) requestRedraw(); }
/** Espera a que toque el mapa para situar un lugar; null lo cancela. */
export function setPlacing(id) { host.placing = id; root.classList.toggle('placing', !!id); if (id) setTool(null); }
export function showPlace(id) {
  const go = () => { const l = getLabelById(labelOf(id)); if (l) flyTo(l.x, l.y, viewport.fitScale * (l.tipo === 'c' || l.tipo === 's' ? 2 : 3.4)); };
  if (loop.ready && viewport.width) requestAnimationFrame(go); else waiting.push(go);
}
export const isDm = () => session.role === 'dm';
