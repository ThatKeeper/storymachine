import { isTauri } from '@tauri-apps/api/core'
import { act } from './api'

/** `true` en el navegador; `false` dentro de la ventana de escritorio. */
export const WEB = !isTauri()

type Reply = { id: number; ok?: unknown; error?: string; file?: { name: string; type: string; bytes: Uint8Array<ArrayBuffer> } }
let worker: Worker | undefined
let next = 0
const wait = new Map<number, { ok: (v: never) => void; bad: (e: Error) => void }>()

function start() {
  const w = new Worker(new URL('./nucleo.worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = ({ data }: MessageEvent<Reply>) => {
    const p = wait.get(data.id)
    wait.delete(data.id)
    if (data.file) download(data.file)
    if (data.error !== undefined) p?.bad(new Error(data.error))
    else p?.ok(data.ok as never)
  }
  w.onerror = () => { for (const p of wait.values()) p.bad(new Error('El núcleo se detuvo. Recarga la página: lo último guardado sigue en su sitio.')); wait.clear() }
  // Pide al navegador que no borre estos datos cuando falte espacio.
  void navigator.storage?.persist?.()
  return w
}
export function webCall<T>(cmd: string, args: object, transfer: Transferable[] = []): Promise<T> {
  worker ??= start()
  const id = ++next
  return new Promise<T>((ok, bad) => { wait.set(id, { ok, bad }); worker!.postMessage({ id, cmd, args }, transfer) })
}
function download(f: NonNullable<Reply['file']>) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([f.bytes], { type: f.type }))
  a.download = f.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
export async function openWorld(file: File) {
  await act('world.open', { bytes: new Uint8Array(await file.arrayBuffer()) }, 'Mundo abierto. Se guardó una copia del anterior.')
}
