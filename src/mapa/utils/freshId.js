// src/utils/freshId.js

/** Número al azar: varias personas añaden cosas al mismo mapa a la vez y no deben coincidir. */
export const freshId = () => 1e9 + Math.floor(Math.random() * 4e15);
/** Número que siempre es el mismo para el mismo texto. */
export function textId(text) {
  let a = 0x811c9dc5, b = 0x1b873593;
  for (const c of text) { a = Math.imul(a ^ c.codePointAt(0), 0x01000193); b = Math.imul(b ^ c.codePointAt(0), 0x5bd1e995); }
  return 1e9 + (a >>> 0) * 0x80000 + (b >>> 13);
}
