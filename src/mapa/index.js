// src/mapa/index.js — el Mapa del Mundo Conocido, montado dentro de la aplicación.
// Procede de ThatKeeper/DnD-tools (carpeta Mapa). Arranca una vez y se vuelve a poner en la página al regresar.
import markup from './markup.html?raw';
import { startApp } from '@/bootstrap';
import { clearHistory } from '@/features/history';
import { getLabelById } from '@/features/labels';
import { flyTo } from '@/features/navigation';
import { host, labelOf, pushPlaces, syncPlaces } from '@/host';
import { flushUserData, loadUserData, sanitizeUserData } from '@/services/storage';
import { loop, session, viewport } from '@/state';
import { renderCategoryList, renderMarkerList, renderRouteList } from '@/ui/lists';
import { requestRedraw } from '@/ui/loop';
import { setTool } from '@/ui/panels';
import { on, root } from '@/utils';

let started = false, last = '', saving = 0;
const waiting = [];
document.addEventListener('visibilitychange', () => { if (document.hidden) flushUserData(); });

/** Pone el mapa en `box` con los datos del mundo. Devuelve cómo quitarlo. */
export function mount(box, { data, places, save, onPlaces, onTap, onPlace }) {
  Object.assign(host, { onPlaces, onTap, onPlace, save: async (d) => { const was = JSON.parse(last || 'null'); last = JSON.stringify(d); saving++; try { await save(d, was); } finally { saving--; } } });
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
  } else setData(data);
  setPlaces(places);
  return () => { flushUserData(); setTool(null); host.placing = null; root.remove(); };
}
/** Mismo contenido, venga en el orden que venga. */
function gist(d) {
  const s = sanitizeUserData(d), by = (a, b) => (String(a.id) < String(b.id) ? -1 : 1);
  const plain = (v) => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.keys(v).sort().map((k) => [k, plain(v[k])]) : v);
  return JSON.stringify(plain({ ...s, nid: 0, markers: s.markers.sort(by), labels: { edits: s.labels.edits, custom: s.labels.custom.sort(by), nid: 0 } }));
}
/** Lo que otra persona o pestaña cambió en el mapa. Lo que se esté guardando aquí va primero. */
export function setData(data) {
  if (saving || flushUserData() || gist(data) === gist(JSON.parse(last || 'null'))) return false;
  last = JSON.stringify(data);
  host.data = data;
  loadUserData();
  clearHistory();
  renderMarkerList();
  renderCategoryList();
  renderRouteList();
  requestRedraw();
  return true;
}
export function setPlaces(places) { if (syncPlaces(places)) requestRedraw(); }
/** Espera a que toque el mapa para situar un lugar; null lo cancela. */
export function setPlacing(id) { host.placing = id; root.classList.toggle('placing', !!id); if (id) setTool(null); }
export function showPlace(id) {
  const go = () => { const l = getLabelById(labelOf(id)); if (l) flyTo(l.x, l.y, viewport.fitScale * (l.tipo === 'c' || l.tipo === 's' ? 2 : 3.4)); };
  if (loop.ready && viewport.width) requestAnimationFrame(go); else waiting.push(go);
}
export const isDm = () => session.role === 'dm';
