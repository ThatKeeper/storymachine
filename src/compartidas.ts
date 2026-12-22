// Fotos que ve todo el que entra en la web. El índice se pide una vez y se recuerda; subir exige la clave.
import { useSyncExternalStore } from 'react'
import { call, type Row } from './api'
import { slug } from './codice'
import { WEB } from './web'

export type Shared = { id: string; image: string; thumb: string }
type Index = { rev: number; fotos: Record<string, Shared[]> }
const CACHE = 'arkenadia-fotos', KEY = 'arkenadia-clave-fotos', UUID = /\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
/** Lo que está en los documentos es igual para todos; lo que crea cada uno, no. */
export const isShared = (k: string) => WEB && /^(razas|bestiario|genetica|clases|trabajos|catalogo|documentos|lore)\//.test(k) && !UUID.test(k)
export const url = (file: string) => `/fotos/${file}`

const get = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* sin almacenamiento local, dura lo que la visita */ } }
let state: { index: Index; key: string } = { index: { rev: -1, fotos: {} }, key: get(KEY) ?? '' }
try { const c = JSON.parse(get(CACHE) ?? 'null') as Index | null; if (c?.fotos) state.index = c } catch { /* copia dañada: se pide de nuevo */ }
const heard = new Set<() => void>()
const set = (s: Partial<typeof state>) => { state = { ...state, ...s }; heard.forEach((f) => f()) }
// La respuesta puede venir de una caché: nunca se retrocede a una versión anterior a la propia.
const take = (i: Index) => { if (i.rev > state.index.rev) { put(CACHE, JSON.stringify(i)); set({ index: i }) } }
let asked = 0
async function refresh() {
  if (!WEB || Date.now() - asked < 30_000) return
  asked = Date.now()
  try { const r = await fetch('/api/fotos'); if (r.ok) take(await r.json() as Index) } catch { /* sin conexión se ve lo último recibido */ }
}
const listen = (f: () => void) => { heard.add(f); void refresh(); return () => { heard.delete(f) } }
export const useShared = () => useSyncExternalStore(listen, () => state)
if (WEB) document.addEventListener('visibilitychange', () => { if (!document.hidden && heard.size) void refresh() })

async function post<T>(body: object, key = state.key): Promise<T> {
  const r = await fetch('/api/fotos', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Clave': encodeURIComponent(key) }, body: JSON.stringify(body) }).catch(() => { throw new Error('No hay conexión con el almacén de fotos.') })
  const out = await r.json().catch(() => ({})) as T & { error?: string }
  if (r.status === 401 && key === state.key) forget()
  if (!r.ok) throw new Error(out.error ?? 'No se pudieron guardar las fotos.')
  return out
}
export const change = async (body: { op: 'añadir' | 'portada' | 'borrar'; key: string; id?: string; image?: string; thumb?: string }) => take(await post<Index>(body))
export async function unlock(key: string) { await post({ op: 'probar' }, key); put(KEY, key); set({ key }) }
export function forget() { put(KEY, null); set({ key: '' }) }

/** Los identificadores de estas filas cambian en cada navegador; su nombre, no. */
export const classPhoto = (c: Row) => ({ photo: `clases/${slug(c.name)}`, was: `clases/${c.id}` })
export const lorePhoto = (e: Row) => ({ photo: e.lore ? `lore/${slug(e.name)}` : `mundo/${e.id}`, was: `mundo/${e.id}` })
export const docPhoto = (d: Row) => ({ photo: d.path.startsWith('Importados/') ? `documentos/${d.id}` : `documentos/${slug(d.path.replace(/\.\w+$/, '')).slice(-160)}`, was: `documentos/${d.id}` })

/** Fotos guardadas solo en este navegador cuya entrada es de todos, con su dirección compartida. */
export async function pending() {
  const [covers, classes, docs, people] = await Promise.all([call<Record<string, string>>('photo.covers'), call<Row[]>('list', { table: 'classes' }), call<Row[]>('list', { table: 'documents' }), call<Row[]>('list', { table: 'entities', where: { lore: 1 } })])
  const to = new Map([...classes.map(classPhoto), ...docs.map(docPhoto), ...people.map(lorePhoto)].map((x) => [x.was, x.photo]))
  const out: { id: string; key: string; image: string; thumb: string }[] = []
  for (const k of Object.keys(covers)) { const key = to.get(k) ?? k; if (isShared(key)) for (const p of await call<Row[]>('photo.list', { key: k })) out.push({ ...p, key }) }
  return out
}
