// src/mapa/host.js — lo que une el mapa con el resto de la aplicación.
// Cada lugar del mundo con sitio en el mapa manda sobre su etiqueta: nombre, posición y tipo son los de su ficha.
import { LABELS, WORLD_HEIGHT, WORLD_WIDTH } from '@/config';
import { session } from '@/state';
import { deepClone, textId } from '@/utils';

export const host = {
  /** Datos guardados del mapa (marcadores, ruta, categorías y etiquetas). */
  data: null,
  save: (_data) => {},
  /** Cambios que hay que llevar a las fichas: [{ id, name, map }]. */
  onPlaces: async (_changes) => {},
  /** Etiqueta tocada, o null al tocar otra cosa. */
  onTap: (_label) => {},
  /** Lugar que se está colocando y qué hacer al tocar el mapa. */
  placing: null,
  onPlace: (_id, _x, _y) => {},
  ready: () => {},
};
/** id de etiqueta → ficha del lugar { id, name, map: { i?, x, y, tipo, oculto? } } */
const linked = new Map();
const base = (i) => ({ texto: LABELS[i][0], x: Math.round(LABELS[i][1] * WORLD_WIDTH), y: Math.round(LABELS[i][2] * WORLD_HEIGHT), estilo: LABELS[i][3] });
let timer = 0, sending = false;

/** Pone las etiquetas de acuerdo con las fichas. Devuelve true si algo cambió. */
export function syncPlaces(places) {
  if (timer || sending) return false;
  const labels = deepClone(session.userData.labels), before = JSON.stringify(labels);
  linked.clear();
  for (const p of places) {
    const m = p.map, want = { texto: p.name, x: m.x, y: m.y, estilo: m.tipo };
    if (Number.isInteger(m.i) && LABELS[m.i]) {
      const id = 'o' + m.i, was = base(m.i), e = { ...labels.edits[id] };
      for (const k of Object.keys(want)) if (want[k] === was[k]) delete e[k]; else e[k] = want[k];
      if (m.oculto) e.oculta = true; else delete e.oculta;
      if (Object.keys(e).some((k) => k !== 'actualizado')) labels.edits[id] = e; else delete labels.edits[id];
      linked.set(id, p);
    } else {
      let c = labels.custom.find((x) => x.lugar === p.id);
      if (!c) labels.custom.push((c = { id: 'c' + textId(p.id), lugar: p.id, tam: 1, rot: 0 }));
      Object.assign(c, want);
      linked.set(c.id, p);
    }
  }
  const alive = new Set(places.map((p) => p.id));
  labels.custom = labels.custom.filter((c) => !c.lugar || alive.has(c.lugar));
  if (JSON.stringify(labels) === before) return false;
  session.userData.labels = labels;
  return true;
}
/** Lleva a las fichas lo que se cambió en el editor de etiquetas, también al deshacer. */
export function pushPlaces() {
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    timer = 0;
    const out = [], { edits, custom } = session.userData.labels;
    for (const [id, p] of linked) {
      const own = custom.find((c) => c.id === id), i = p.map.i;
      const now = id[0] === 'o' ? { ...base(i), ...edits[id] } : own;
      const map = now ? { ...(id[0] === 'o' ? { i } : {}), x: now.x, y: now.y, tipo: now.estilo, ...(now.oculta ? { oculto: true } : {}) } : null;
      const name = now ? now.texto.trim() || p.name : p.name;
      if (name === p.name && JSON.stringify(map) === JSON.stringify(ordered(p.map))) continue;
      out.push({ id: p.id, name, map });
      if (map) linked.set(id, { id: p.id, name, map }); else linked.delete(id);
    }
    if (!out.length) return;
    sending = true;
    try { await host.onPlaces(out); } finally { sending = false; }
  }, 600);
}
const ordered = (m) => ({ ...(Number.isInteger(m.i) ? { i: m.i } : {}), x: m.x, y: m.y, tipo: m.tipo, ...(m.oculto ? { oculto: true } : {}) });

export const describeLabel = (l) => ({ label: l.id, name: l.texto, tipo: l.tipo, x: Math.round(l.x), y: Math.round(l.y), i: l.original ? +l.id.slice(1) : null, place: linked.get(l.id)?.id ?? null });
export const labelOf = (placeId) => [...linked].find(([, p]) => p.id === placeId)?.[0];
