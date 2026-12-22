// src/utils/byId.js

/** Caja del mapa: existe aunque no esté puesta en la página, así que nada se busca en el documento. */
// (El Web Worker de geometría también carga esta carpeta y no tiene documento.)
export const root = typeof document === 'undefined' ? null : document.createElement('div');
if (root) root.className = 'mapa-mundo';

/** Elemento del mapa por su id. */
export const byId = (id) => root.querySelector('#' + id);
