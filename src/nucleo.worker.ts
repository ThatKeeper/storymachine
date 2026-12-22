/// <reference lib="webworker" />
// Ejecuta el núcleo fuera de la interfaz. El mundo está en memoria y, tras cada cambio,
// se guarda entero en IndexedDB antes de responder: si la interfaz dice «Guardado», lo está.
import { strToU8, zipSync } from 'fflate'
import init, { Mundo } from './nucleo/sm_web'

type Bytes = Uint8Array<ArrayBuffer>
const KEEP_AUTO = 14
let db: IDBDatabase
let mundo: Mundo
let saved = 0

const request = <T>(r: IDBRequest<T>) => new Promise<T>((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error) })
const read = <T>(store: string, f: (s: IDBObjectStore) => IDBRequest<T>) => request(f(db.transaction(store).objectStore(store)))
function write(f: (t: IDBTransaction) => void) {
  return new Promise<void>((ok, bad) => {
    const t = db.transaction(['mundo', 'copias'], 'readwrite', { durability: 'strict' })
    t.oncomplete = () => ok()
    t.onerror = t.onabort = () => bad(new Error(`El navegador no pudo guardar (${t.error?.message ?? 'sin espacio'}). Descarga el mundo desde Ajustes antes de cerrar.`))
    f(t)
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
async function replace(bytes: Bytes) {
  const nuevo = new Mundo(bytes) // si el archivo no es válido, falla aquí y no cambia nada
  const safety = await backup('antes-de-restaurar')
  await write((t) => t.objectStore('mundo').put(nuevo.bytes(), 'actual'))
  mundo.free()
  mundo = nuevo
  saved = mundo.cambios()
  return safety
}

async function open() {
  // Dos pestañas con el mismo mundo se pisarían. El margen cubre una recarga de la página.
  await new Promise<void>((ok, bad) => {
    navigator.locks.request('storymachine', { signal: AbortSignal.timeout(4000) }, () => { ok(); return new Promise(() => {}) })
      .catch(() => bad(new Error('STORYMACHINE ya está abierta en otra pestaña. Ciérrala y recarga esta.')))
  })
  const [, d] = await Promise.all([init(), new Promise<IDBDatabase>((ok, bad) => {
    const r = indexedDB.open('storymachine', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('mundo'); r.result.createObjectStore('copias') }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => bad(new Error('Este navegador no permite guardar datos. Sal del modo privado o prueba con otro.'))
  })])
  db = d
  const bytes = await read<Bytes | undefined>('mundo', (s) => s.get('actual'))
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
      return { ok: await replace(b) }
    }
    case 'world.open': return { ok: await replace(args.bytes as Bytes) }
    case 'world.download': return { ok: null, file: { name: `Arkenadia ${stamp()}.arkenadia`, type: 'application/octet-stream', bytes: mundo.bytes() as Bytes } }
    case 'export': {
      const notes = JSON.parse(mundo.notas()) as [string, string][]
      const name = `Arkenadia ${stamp()}.zip`
      return { ok: name, file: { name, type: 'application/zip', bytes: zipSync(Object.fromEntries(notes.map(([p, t]) => [p, strToU8(t)]))) as Bytes } }
    }
    default: {
      const r = JSON.parse(mundo.call(cmd, JSON.stringify(args))) as unknown
      await persist()
      return { ok: r }
    }
  }
}

// Una orden cada vez y en el orden en que llegan.
const ready = open()
ready.catch(() => {})
let queue: Promise<unknown> = ready.catch(() => {})
self.onmessage = ({ data }: MessageEvent<{ id: number; cmd: string; args: Record<string, unknown> }>) => {
  queue = queue.then(async () => {
    try { await ready; postMessage({ id: data.id, ...(await run(data.cmd, data.args)) }) }
    catch (e) { postMessage({ id: data.id, error: e instanceof Error ? e.message : String(e) }) }
  })
}
