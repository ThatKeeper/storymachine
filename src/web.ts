import { isTauri } from '@tauri-apps/api/core'
import { useSyncExternalStore } from 'react'
import { act, changed, toast } from './api'
import type { Status } from './nucleo.worker'

/** `true` en el navegador; `false` dentro de la ventana de escritorio. */
export const WEB = !isTauri()

type Download = { name: string; type: string; bytes: Uint8Array<ArrayBuffer> }
type Reply = { ok?: unknown; error?: string; file?: Download; wrote?: boolean }
type Job = { cmd: string; args: object; ok: (v: never) => void; bad: (e: Error) => void; since: number; seen: boolean }
type Msg = { k: 'ask'; tab: string; id: number; cmd: string; args: object } | { k: 'seen'; tab: string; id: number } | { k: 'reply'; tab: string; id: number; reply: Reply } | { k: 'lead' } | { k: 'event'; event: string; data?: unknown }

// Todas las pestañas comparten un solo núcleo. Lo lleva la que tiene el candado y las demás le hablan por un canal;
// al cerrarse, otra toma el candado y sigue desde lo guardado.
const LOCK = 'arkenadia-nucleo', DEAD = 4000
const tab = crypto.randomUUID(), jobs = new Map<number, Job>(), work = new Map<number, { tab: string; id: number }>()
let next = 0, count = 0, worker: Worker | undefined, channel: BroadcastChannel | undefined, waitLock: AbortController | undefined

let status: Status = { pending: 0, error: '' }
const heard = new Set<() => void>()
/** Cómo va la base compartida. `shared` es falso si la web no tiene ninguna conectada. */
export const useStatus = () => useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f) } }, () => status)

function settle(id: number, r: Reply) {
  const j = jobs.get(id)
  if (!j) return
  jobs.delete(id)
  if (r.file) download(r.file)
  if (r.error !== undefined) j.bad(new Error(r.error)); else j.ok(r.ok as never)
}
function hear(event: string, data?: unknown) {
  if (event === 'change') changed()
  else if (event === 'status') { status = data as Status; heard.forEach((f) => f()) }
  else if (event === 'notice') { const n = data as { text: string; bad?: boolean }; if (!document.hidden) toast(n.text, n.bad) }
}
const send = (m: Msg) => channel!.postMessage(m)
const shout = (event: string, data?: unknown) => { hear(event, data); send({ k: 'event', event, data }) }
function pass(from: string, id: number, cmd: string, args: object) { const n = ++count; work.set(n, { tab: from, id }); worker!.postMessage({ id: n, cmd, args }) }
function push(id: number, j: Job) { if (worker) pass(tab, id, j.cmd, j.args); else { j.since = Date.now(); j.seen = false; send({ k: 'ask', tab, id, cmd: j.cmd, args: j.args }) } }

function lead() {
  if (worker) return
  worker = new Worker(new URL('./nucleo.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<Reply & { id?: number; event?: string; data?: unknown }>) => {
    if (data.event) return shout(data.event, data.data)
    const { id, ...reply } = data, to = work.get(id!)
    work.delete(id!)
    if (!to) return
    if (to.tab === tab) settle(to.id, reply); else send({ k: 'reply', tab: to.tab, id: to.id, reply })
    // Quien hizo el cambio ya refresca por su cuenta; el resto se entera aquí.
    if (reply.wrote) { if (to.tab !== tab) changed(); send({ k: 'event', event: 'change' }) }
  }
  worker.onerror = () => { for (const id of [...jobs.keys()]) settle(id, { error: 'El núcleo se detuvo. Recarga la página: lo último guardado sigue en su sitio.' }) }
  // Pide al navegador que no borre estos datos cuando falte espacio.
  void navigator.storage?.persist?.()
  for (const [id, j] of jobs) push(id, j)
  send({ k: 'lead' })
}
/** Pide el candado y lo guarda hasta cerrar la pestaña, o hasta que otra lo reclame porque esta no respondía. */
function claim(options: LockOptions) {
  return navigator.locks.request(LOCK, options, (l) => { if (!l) return false; lead(); return new Promise<boolean>(() => {}) })
}
async function join() {
  try { if (await claim({ ifAvailable: true }) === false) { waitLock = new AbortController(); await claim({ signal: waitLock.signal }) } }
  catch { if (!stealing) leave() }
}
function leave() {
  worker?.terminate(); worker = undefined; work.clear()
  for (const [id, j] of jobs) push(id, j)
  void join()
}
let stealing = false
/** El móvil congela las pestañas de fondo: si la que manda no contesta, esta ocupa su lugar. */
function check() {
  if (worker || stealing || document.hidden) return
  const late = [...jobs.values()].some((j) => !j.seen && Date.now() - j.since > DEAD)
  if (!late) return
  stealing = true; waitLock?.abort()
  claim({ steal: true }).catch(() => leave())
  setTimeout(() => { stealing = false }, 1000)
}
function start() {
  channel = new BroadcastChannel(LOCK)
  channel.onmessage = ({ data: m }: MessageEvent<Msg>) => {
    if (m.k === 'ask') { if (worker) { send({ k: 'seen', tab: m.tab, id: m.id }); pass(m.tab, m.id, m.cmd, m.args) } }
    else if (m.k === 'event') hear(m.event, m.data)
    else if (m.k === 'lead') { for (const [id, j] of jobs) if (!worker) push(id, j) }
    else if (m.tab === tab) { if (m.k === 'seen') { const j = jobs.get(m.id); if (j) j.seen = true } else settle(m.id, m.reply) }
  }
  void join()
  setInterval(check, 500)
  // Mientras alguien mira y toca la web, se pregunta cada pocos segundos si hay algo nuevo. En reposo, no.
  let touched = Date.now()
  const pulse = () => { if (!document.hidden && Date.now() - touched < 300_000) webCall<Status>('sync.pulse', {}).then((s) => hear('status', s), () => {}) }
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(e, () => { const idle = Date.now() - touched > 300_000; touched = Date.now(); if (idle) pulse() }, { passive: true })
  document.addEventListener('visibilitychange', () => { touched = Date.now(); pulse() })
  addEventListener('online', pulse)
  setTimeout(pulse, 300)
  setInterval(pulse, 4000)
}
export function webCall<T>(cmd: string, args: object): Promise<T> {
  if (!channel) start()
  const id = ++next
  return new Promise<T>((ok, bad) => { const j: Job = { cmd, args, ok, bad, since: Date.now(), seen: false }; jobs.set(id, j); push(id, j) })
}
function download(f: Download) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([f.bytes], { type: f.type }))
  a.download = f.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
export async function openWorld(file: File) {
  await act('world.open', { bytes: new Uint8Array(await file.arrayBuffer()) }, status.shared ? 'Contenido añadido al mundo de todos.' : 'Mundo abierto. Se guardó una copia del anterior.')
}
