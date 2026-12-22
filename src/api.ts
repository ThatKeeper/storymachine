import { invoke, isTauri } from '@tauri-apps/api/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { webCall } from './web'

// El núcleo devuelve JSON validado en Rust; en la interfaz se trata como filas abiertas.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = any

export async function call<T = Row>(cmd: string, args: object = {}): Promise<T> {
  if (isTauri()) return invoke<T>('call', { cmd, args }).catch((e) => { throw new Error(String(e)) })
  return webCall<T>(cmd, args)
}

const bus = new EventTarget()
// Lo leído se recuerda hasta el siguiente cambio: volver a una pantalla la muestra al instante.
const seen = new Map<string, unknown>()
let version = 0, flying = 0
export const changed = () => { version++; seen.clear(); bus.dispatchEvent(new Event('change')) }
/** Espera a que terminen las lecturas en curso, como mucho un cuarto de segundo. */
export async function idle() {
  const end = performance.now() + 250
  for (let calm = 0; calm < 2 && performance.now() < end; ) { await new Promise((r) => setTimeout(r, 6)); calm = flying ? 0 : calm + 1 }
}
export const toast = (text: string, bad = false) => bus.dispatchEvent(new CustomEvent('toast', { detail: { text, bad } }))
export const onBus = (type: string, f: (e: Event) => void) => { bus.addEventListener(type, f); return () => bus.removeEventListener(type, f) }

/** Ejecuta un cambio, avisa de los errores y refresca las vistas. Devuelve `undefined` si falla. */
export async function act<T = Row>(cmd: string, args: object = {}, done?: string): Promise<T | undefined> {
  try {
    const r = await call<T>(cmd, args)
    changed()
    if (done) toast(done)
    return r
  } catch (e) { toast((e as Error).message, true); return undefined }
}
export const save = (table: string, row: object, label: string, done?: string) => act('save', { table, row, label }, done)
export const remove = (table: string, id: string, label: string) => act('delete', { table, id, label }, 'Borrado. Puedes deshacerlo con Ctrl+Z.')

/** Lee datos del núcleo y los refresca tras cada cambio. */
export function useData<T = Row>(cmd: string | null, args: object = {}): { data?: T; error?: string; reload: () => void } {
  const key = JSON.stringify([cmd, args])
  const [st, set] = useState<{ key: string; data?: T; error?: string }>({ key, data: seen.get(key) as T | undefined })
  const live = useRef(0)
  const load = useCallback(() => {
    const [c, a] = JSON.parse(key) as [string | null, object]
    if (!c) return
    const n = ++live.current, v = version
    flying++
    call<T>(c, a).then((data) => { if (v === version && c !== 'search') seen.set(key, data); if (n === live.current) set({ key, data }) }, (e: Error) => { if (n === live.current) set({ key, error: e.message }) }).finally(() => { flying-- })
  }, [key])
  useEffect(() => { load(); return onBus('change', load) }, [load])
  return st.key === key ? { data: st.data, error: st.error, reload: load } : { data: seen.get(key) as T | undefined, reload: load }
}

const waiting = new Set<object>() // campos con texto aún sin enviar
let pendingEdits = 0 // guardados que aún no han llegado al disco
const pending = new Set<() => Promise<void>>()
export const unsaved = () => pendingEdits > 0 || waiting.size > 0
export const flushAll = () => Promise.all([...pending].map((f) => f()))
export type SaveState = 'guardado' | 'pendiente' | 'error'

/** Campos con guardado automático: escribe tras una pausa, al salir de la vista y al cerrar la app. */
export function useDraft(table: string, row: Row, label: string) {
  const [draft, setDraft] = useState<Row>(row)
  const [state, setState] = useState<SaveState>('guardado')
  const dirty = useRef<Record<string, unknown>>({})
  const timer = useRef(0)
  const flying = useRef(0) // guardados enviados que aún no han vuelto
  const id = row.id as string
  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const patch = dirty.current
    if (!Object.keys(patch).length) return
    dirty.current = {}
    waiting.delete(dirty)
    pendingEdits++; flying.current++
    try {
      await call('save', { table, row: { ...patch, id }, label, coalesce: true }).finally(() => flying.current--)
      if (!flying.current && !Object.keys(dirty.current).length) setState('guardado')
      changed()
    } catch (e) {
      dirty.current = { ...patch, ...dirty.current } // no se pierde lo escrito
      waiting.add(dirty)
      setState('error'); toast((e as Error).message, true)
    } finally { pendingEdits-- }
  }, [table, id, label])
  useEffect(() => { pending.add(flush); return () => { pending.delete(flush); void flush() } }, [flush])
  // Un cambio externo (deshacer, otra vista) entra solo si no hay texto sin guardar.
  useEffect(() => { if (!flying.current && !Object.keys(dirty.current).length) setDraft(row) }, [row])
  const set = (patch: Record<string, unknown>) => {
    setDraft((d: Row) => ({ ...d, ...patch }))
    dirty.current = { ...dirty.current, ...patch }
    waiting.add(dirty)
    setState('pendiente')
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), 700)
  }
  return { draft, set, state, flush }
}
