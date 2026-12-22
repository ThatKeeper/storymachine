// Fotos de cualquier entrada. Se reducen al subirlas porque el mundo entero se guarda en el navegador.
import { useState } from 'react'
import { act, remove, type Row, save, toast, useData } from './api'
import { Confirm, Dialog } from './ui'

const LIMIT = 560_000
function draw(b: ImageBitmap, side: number, limit: number) {
  const c = document.createElement('canvas')
  for (let s = side, q = 0.84; ; s *= 0.85, q = Math.max(0.6, q - 0.06)) {
    const k = Math.min(1, s / Math.max(b.width, b.height))
    c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k))
    const g = c.getContext('2d')!
    g.drawImage(b, 0, 0, c.width, c.height)
    let out = c.toDataURL('image/webp', q)
    if (!out.startsWith('data:image/webp')) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); out = c.toDataURL('image/jpeg', q) }
    if (out.length <= limit) return out
  }
}
async function shrink(f: File) {
  const b = await createImageBitmap(f).catch(() => { throw new Error(`No se pudo leer ${f.name}. Prueba con JPG, PNG o WebP.`) })
  try { return { image: draw(b, 1400, LIMIT), thumb: draw(b, 520, 90_000) } } finally { b.close() }
}

/** Portada de cada entrada que tiene fotos. */
export const useCovers = () => useData<Record<string, string>>('photo.covers').data ?? {}

/** La galería de una entrada: portada grande, miniaturas y un sitio donde soltar más. */
export function Photos({ of, name }: { of: string; name: string }) {
  const { data } = useData<Row[]>('photo.list', { key: of })
  const [busy, setBusy] = useState(false), [over, setOver] = useState(false), [open, setOpen] = useState<number>()
  const take = async (list?: FileList | null) => {
    const fs = [...(list ?? [])]
    if (!fs.length || busy) return
    setBusy(true)
    const files = []
    for (const f of fs) try { files.push(await shrink(f)) } catch (e) { toast((e as Error).message, true) }
    if (files.length) await act('photo.add', { key: of, files, label: `Fotos de ${name}` }, files.length === 1 ? 'Foto añadida.' : `${files.length} fotos añadidas.`)
    setBusy(false)
  }
  if (!data) return null
  const n = data.length, at = open === undefined ? undefined : Math.min(open, n - 1), one = at === undefined ? undefined : data[at]
  return <section className={`photos${n ? '' : ' none'}${over ? ' over' : ''}`} aria-label={`Fotos de ${name}`} onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files) }}>
    {n > 0 && <button className="cover" aria-label={`Ampliar la portada de ${name}`} onClick={() => setOpen(0)}><img src={data[0].image} alt={`${name}, portada`} /></button>}
    <div className="shots">{data.slice(1).map((p, i) => <button key={p.id} aria-label={`Ampliar la foto ${i + 2} de ${name}`} onClick={() => setOpen(i + 1)}><img src={p.thumb} alt="" /></button>)}
      <label className="button add">{busy ? 'Guardando…' : n ? 'Añadir más fotos' : 'Añadir fotos'}<input className="hidden" type="file" accept="image/*" multiple disabled={busy} aria-label={`Añadir fotos de ${name}`} onChange={(e) => { void take(e.target.files); e.target.value = '' }} /></label>
      {!n && <small>Elige una o varias, o arrástralas aquí.</small>}</div>
    {one && at !== undefined && <Dialog title={n > 1 ? `${name}: foto ${at + 1} de ${n}` : name} onClose={() => setOpen(undefined)} wide><img className="big-shot" src={one.image} alt={`${name}, foto ${at + 1}`} />
      <div className="row between"><div className="row">{n > 1 && <><button onClick={() => setOpen((at + n - 1) % n)}>Anterior</button><button onClick={() => setOpen((at + 1) % n)}>Siguiente</button></>}</div>
        <div className="row">{at > 0 && <button onClick={async () => { if (await save('photos', { id: one.id, position: data[0].position - 1 }, `Portada de ${name}`, 'Portada cambiada.')) setOpen(0) }}>Usar de portada</button>}<Confirm ask="Sí, borrar la foto" onYes={() => { if (n === 1) setOpen(undefined); void remove('photos', one.id, `Borrar foto de ${name}`) }}>Borrar foto</Confirm></div></div></Dialog>}
  </section>
}
/** Para las entradas que no tienen página propia: rasgos y objetos. */
export function PhotoButton({ of, name, has }: { of: string; name: string; has: boolean }) {
  const [open, set] = useState(false)
  return <><button className="quiet photo-btn" aria-label={`${has ? 'Ver fotos' : 'Añadir fotos'} de ${name}`} onClick={() => set(true)}>{has ? 'Ver fotos' : 'Añadir fotos'}</button>{open && <Dialog title={name} onClose={() => set(false)} wide><Photos of={of} name={name} /></Dialog>}</>
}
