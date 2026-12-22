// src/ui/panels/setTab.js
import { root } from '@/utils';

/** Activa una pestaña del panel de herramientas. */
export function setTab(t) {
  for (const b of root.querySelectorAll('#tabs button'))
    b.setAttribute('aria-selected', String(b.dataset.t === t));
  for (const p of root.querySelectorAll('#dock section')) p.hidden = p.dataset.p !== t;
  try {
    sessionStorage.setItem('mapaTab', t);
  } catch (e) {}
}
