// src/ui/panels/syncViewOptions.js
import { dom, session } from '@/state';
import { root } from '@/utils';

/** Sincroniza las casillas de vista y la visibilidad del minimapa. */
export function syncViewOptions() {
  dom.mini.hidden = !session.viewOptions.mini;
  for (const i of root.querySelectorAll('#dock input[data-v]'))
    i.checked = !!session.viewOptions[i.dataset.v];
}
