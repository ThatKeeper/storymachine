/// <reference lib="webworker" />
// Ejecuta el núcleo fuera de la interfaz. El mundo está en memoria y, tras cada cambio, se guarda entero en
// IndexedDB antes de responder. Después se sube a la base compartida y se baja lo de los demás.
import { strToU8, zipSync } from 'fflate'
import init, { Mundo } from './nucleo/sm_web'

type Bytes = Uint8Array<ArrayBuffer>
const KEEP_AUTO = 14
let db: IDBDatabase
let mundo: Mundo
let saved = 0

const request = <T>(r: IDBRequest<T>) => new Promise<T>((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error) })
const read = <T>(store: string, f: (s: IDBObjectStore) => IDBRequest<T>) => request(f(db.transaction(store).objectStore(store)))
let turn = 0 // sube cada vez que otra pestaña toma el mando: la anterior deja de poder escribir
function write(f: (t: IDBTransaction) => void, claim = false) {
  return new Promise<void>((ok, bad) => {
    let lost = false
    const t = db.transaction(['mundo', 'copias'], 'readwrite', { durability: 'strict' })
    t.oncomplete = () => ok()
    t.onerror = t.onabort = () => bad(new Error(lost ? 'Otra pestaña se hizo cargo. Vuelve a intentarlo.' : `El navegador no pudo guardar (${t.error?.message ?? 'sin espacio'}). Descarga el mundo desde Ajustes antes de cerrar.`))
    const m = t.objectStore('mundo'), now = m.get('turno')
    now.onsuccess = () => {
      if (claim) { turn = (now.result ?? 0) + 1; m.put(turn, 'turno') } else if (now.result !== turn) { lost = true; t.abort(); return }
      f(t)
    }
  })
}
const stamp = () => new Date().toISOString().slice(0, 19).replace(/:/g, '-')
const names = async () => ((await read('copias', (s) => s.getAllKeys())) as string[]).sort().reverse()

async function backup(tag: string) {
  const old = await names()
  let name = `${stamp()}_${tag}.arkenadia`
  for (let n = 2; old.includes(name); n++) name = `${stamp()}_${tag}-${n}.arkenadia`
  const bytes = mundo.bytes()
  const extra = tag === 'auto' ? old.filter((n) => n.includes('_auto')).slice(KEEP_AUTO - 1) : []
  await write((t) => { const s = t.objectStore('copias'); s.put(bytes, name); extra.forEach((n) => s.delete(n)) })
  return name
}
async function replace(bytes: Bytes, all: boolean) {
  // En un mundo compartido una copia vuelve a poner lo suyo, sin quitar lo que otros hayan añadido.
  if (core<State>('sync.state').world) {
    const safety = await backup('antes-de-restaurar')
    mundo.mezclar(bytes, all)
    await persist()
    return safety
  }
  const nuevo = new Mundo(bytes) // si el archivo no es válido, falla aquí y no cambia nada
  const safety = await backup('antes-de-restaurar')
  await write((t) => t.objectStore('mundo').put(nuevo.bytes(), 'actual'))
  mundo.free()
  mundo = nuevo
  saved = mundo.cambios()
  return safety
}

async function open() {
  const [, d] = await Promise.all([init(), new Promise<IDBDatabase>((ok, bad) => {
    const r = indexedDB.open('storymachine', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('mundo'); r.result.createObjectStore('copias') }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => bad(new Error('Este navegador no permite guardar datos. Sal del modo privado o prueba con otro.'))
  })])
  db = d
  // Las versiones de antes de compartir usaban este candado y guardarían encima sin saberlo.
  if ((await navigator.locks.query()).held?.some((l) => l.name === 'storymachine')) throw new Error('Hay otra pestaña abierta con la versión anterior de la web. Ciérrala y recarga esta.')
  await write(() => {}, true)
  const bytes = await read<Bytes | undefined>('mundo', (s) => s.get('actual'))
  had = !!bytes
  mundo = new Mundo(bytes)
  await persist(true)
  if (!(await names()).some((n) => n.startsWith(stamp().slice(0, 10)))) await backup('auto')
}
async function persist(force = false) {
  const n = mundo.cambios()
  if (n === saved && !force) return
  const bytes = mundo.bytes()
  await write((t) => t.objectStore('mundo').put(bytes, 'actual'))
  saved = n
}

type File = { name: string; type: string; bytes: Bytes }
async function run(cmd: string, args: Record<string, unknown>): Promise<{ ok: unknown; file?: File }> {
  switch (cmd) {
    case 'backup.create': return { ok: await backup('manual') }
    case 'backup.list': {
      const out = []
      for (const name of await names()) out.push({ name, bytes: ((await read('copias', (s) => s.get(name))) as Bytes).length })
      return { ok: out }
    }
    case 'backup.restore': {
      const b = await read<Bytes | undefined>('copias', (s) => s.get(args.name as string))
      if (!b) throw new Error('No encuentro esa copia.')
      return { ok: await replace(b, true) }
    }
    case 'world.open': return { ok: await replace(args.bytes as Bytes, false) }
    case 'world.download': return { ok: null, file: { name: `Arkenadia ${stamp()}.arkenadia`, type: 'application/octet-stream', bytes: mundo.bytes() as Bytes } }
    case 'export': {
      const notes = JSON.parse(mundo.notas()) as [string, string][]
      const name = `Arkenadia ${stamp()}.zip`
      return { ok: name, file: { name, type: 'application/zip', bytes: zipSync(Object.fromEntries(notes.map(([p, t]) => [p, strToU8(t)]))) as Bytes } }
    }
    case 'sync.pulse': if (Date.now() > next) void sync(); return { ok: status }
    default: {
      const r = core(cmd, args)
      await persist()
      return { ok: r }
    }
  }
}

// ---- Base compartida ----

type State = { world: string | null; rev: number; pending: number }
type Page = { world: string; rev: number; last: boolean; rows: unknown[]; bad?: unknown[]; off?: boolean; error?: string }
/** `shared` falta mientras no se sabe; es falso si la web no tiene una base de datos conectada. */
export type Status = { shared?: boolean; pending: number; error: string }
let status: Status = { pending: 0, error: '' }
let had = false, busy = false, again = false, next = 0, soon = 0
const core = <T = unknown>(cmd: string, args: object = {}) => JSON.parse(mundo.call(cmd, JSON.stringify(args))) as T
const tell = (event: string, data?: unknown) => postMessage({ event, data })
const say = (s: Partial<Status>) => { const n = { ...status, ...s }; if (JSON.stringify(n) !== JSON.stringify(status)) { status = n; tell('status', status) } }

async function ask(url: string, body?: string): Promise<Page> {
  const r = await fetch(url, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 50_000 }).catch(() => { throw new Error('Sin conexión.') })
  const p = await r.json().catch(() => ({})) as Page
  if (!r.ok && !p.off && r.status !== 409) throw new Error(p.error ?? 'La base de datos no responde.')
  return p
}
/** Un paso corto con el mundo, entre orden y orden de la interfaz. */
const step = <T>(f: () => T | Promise<T>): Promise<T> => { const r = queue.then(f); queue = r.catch(() => {}); return r }
async function take(p: Page) {
  for (;;) {
    const got = p
    await step(async () => {
      if (!got.rows.length) return
      const n = core<number>('sync.in', got)
      await persist()
      if (n) tell('change')
    })
    if (p.last) return
    p = await ask(`/api/mundo?since=${p.rev}&world=${p.world}`)
  }
}
async function round() {
  let st = await step(() => core<State>('sync.state'))
  const first = await ask(`/api/mundo?since=${st.rev}&world=${st.world ?? ''}`)
  if (first.off) { next = Date.now() + 300_000; say({ shared: false, error: '' }); return }
  const joining = first.world !== st.world
  if (joining) await step(async () => { if (had) await backup('antes-de-compartir'); core('sync.join', { world: first.world }); await persist() })
  await take(first)
  let up = 0
  for (;;) {
    const o = await step(() => core<{ changes: { t: string; id: string }[]; size: number }>('sync.out'))
    if (!o.changes.length) break
    say({ pending: o.changes.length })
    let bad: unknown[] = []
    if (o.size > 4_200_000) { bad = o.changes; await step(async () => { core('sync.sent', { list: o.changes }); await persist() }) }
    else {
      st = await step(() => core<State>('sync.state'))
      const p = await ask('/api/mundo', JSON.stringify({ world: first.world, since: st.rev, changes: o.changes }))
      if (p.world !== first.world) { again = true; return }
      await step(async () => { core('sync.sent', { list: o.changes }); await persist() })
      bad = p.bad ?? []; up += o.changes.length - bad.length
      await take(p)
    }
    if (bad.length) tell('notice', { text: `${bad.length === 1 ? 'Un cambio no se pudo' : `${bad.length} cambios no se pudieron`} compartir: es demasiado grande o no es válido. Sigue en este navegador.`, bad: true })
  }
  if (joining && had && up) tell('notice', { text: 'Lo que tenías guardado en este navegador ya está en la base compartida.' })
  say({ shared: true, pending: 0, error: '' })
}
async function sync() {
  if (busy) { again = true; return }
  busy = true
  try { await ready; do { again = false; next = Date.now() + 3000; await round() } while (again) }
  catch (e) {
    next = Date.now() + 8000
    const p = await step(() => core<State>('sync.state').pending).catch(() => 0)
    say({ error: e instanceof Error ? e.message : String(e), pending: p })
  } finally { busy = false }
}

// Una orden cada vez y en el orden en que llegan.
const ready = open()
ready.catch(() => {})
let queue: Promise<unknown> = ready.catch(() => {})
self.onmessage = ({ data }: MessageEvent<{ id: number; cmd: string; args: Record<string, unknown> }>) => {
  queue = queue.then(async () => {
    try {
      await ready
      const n = mundo.cambios(), r = await run(data.cmd, data.args), wrote = mundo.cambios() !== n
      postMessage({ id: data.id, wrote, ...r })
      if (wrote && status.shared !== false) { clearTimeout(soon); soon = self.setTimeout(() => void sync(), 150) }
    }
    catch (e) { postMessage({ id: data.id, error: e instanceof Error ? e.message : String(e) }) }
  })
}
void ready.then(sync, () => {})
