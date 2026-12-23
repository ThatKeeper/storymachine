// Fotos de cualquier entrada. Se reducen al subirlas.
import { type FormEvent, useEffect, useState } from 'react'
import { act, remove, type Row, save, toast, useData } from './api'
import { change, forget, isShared, pending, unlock, url, useShared } from './compartidas'
import { Confirm, Dialog, Field } from './ui'
import { useStatus } from './web'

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

/** La portada de una entrada: la compartida, o la que solo está en este navegador. */
export function useCovers() {
  const mine = useData<Record<string, string>>('photo.covers').data, { index } = useShared()
  return (key?: string, was?: string) => { const s = key && isShared(key) ? index.fotos[key]?.[0] : undefined; return s ? url(s.thumb) : mine?.[key ?? ''] ?? mine?.[was ?? ''] }
}

export function KeyDialog({ onClose, onDone }: { onClose: () => void; onDone?: () => void }) {
  const [v, set] = useState(''), [bad, setBad] = useState(''), [busy, setBusy] = useState(false)
  const go = async (e: FormEvent) => { e.preventDefault(); setBusy(true); try { await unlock(v.trim()); toast('Clave guardada en este navegador.'); onClose(); onDone?.() } catch (x) { setBad((x as Error).message); setBusy(false) } }
  return <Dialog title="Clave de las fotos" onClose={onClose}><form onSubmit={(e) => void go(e)}><p>Las fotos las ve todo el que entra. Para añadirlas, ordenarlas o borrarlas hace falta la clave.</p>
    <Field label="Clave">{(id) => <input id={id} type="password" autoComplete="off" autoFocus value={v} onChange={(e) => { set(e.target.value); setBad('') }} />}</Field>{bad && <p className="note" role="alert">{bad}</p>}<div className="row end"><button className="primary" disabled={!v.trim() || busy}>{busy ? 'Comprobando…' : 'Usar clave'}</button></div></form></Dialog>
}

/** Sube los archivos a la entrada: a la web si es de todos, o a este navegador si es propia. */
export async function upload(of: string, name: string, list: File[]) {
  const all = isShared(of), files = []
  let n = 0
  for (const f of list) try { const p = await shrink(f); if (all) { await change({ op: 'añadir', key: of, ...p }); n++ } else files.push(p) } catch (e) { toast((e as Error).message, true); if (all && !(e as Error).message.startsWith('No se pudo leer')) break }
  if (files.length && await act('photo.add', { key: of, files, label: `Fotos de ${name}` })) n = files.length
  if (n) toast(n === 1 ? 'Foto añadida.' : `${n} fotos añadidas.`)
}
/** Manda a la web fotos que solo estaban aquí. Cada una se quita de este navegador cuando ya está arriba. */
async function publish(list: { id: string; key: string; image: string; thumb: string }[]) {
  let n = 0
  for (const p of list) try { await change({ op: 'añadir', key: p.key, image: p.image, thumb: p.thumb }); n++; await act('delete', { table: 'photos', id: p.id, label: 'Publicar foto' }) } catch (e) { toast((e as Error).message, true); break }
  if (n) toast(n === 1 ? 'Foto publicada para todos.' : `${n} fotos publicadas para todos.`)
}

export const Cover = ({ src }: { src?: string }) => src ? <img className="post-img" src={src} alt="" loading="lazy" /> : null
/** Botón en la esquina de una tarjeta para ponerle foto sin abrirla. */
export function CardPhoto({ of, name }: { of: string; name: string }) {
  const [busy, set] = useState(false), { key } = useShared()
  if (isShared(of) && !key) return null
  return <label className="card-photo" title="Añadir foto">{busy ? 'Subiendo…' : 'Añadir foto'}<input className="hidden" type="file" accept="image/*" multiple disabled={busy} aria-label={`Poner foto a ${name}`} onChange={async (e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) { set(true); await upload(of, name, l); set(false) } }} /></label>
}

type Shot = { id: string; image: string; thumb: string; mine: boolean; position?: number }
/** La galería de una entrada: portada grande, miniaturas y un sitio donde soltar más. */
export function Photos({ of, was, name }: { of: string; was?: string; name: string }) {
  const all = isShared(of), { index, key } = useShared(), { shared } = useStatus()
  const a = useData<Row[]>('photo.list', { key: of }).data, b = useData<Row[]>(was && was !== of ? 'photo.list' : null, { key: was }).data
  const [busy, setBusy] = useState(false), [over, setOver] = useState(false), [open, setOpen] = useState<number>(), [ask, setAsk] = useState(false)
  const mine: Shot[] = [...(a ?? []), ...(b ?? [])].map((p) => ({ ...p, mine: true }))
  const data: Shot[] = [...(all ? index.fotos[of] ?? [] : []).map((p) => ({ id: p.id, image: url(p.image), thumb: url(p.thumb), mine: false })), ...mine]
  const locked = all && !key
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); return true } catch (e) { toast((e as Error).message, true); return false } finally { setBusy(false) } }
  const take = (l: File[]) => { if (l.length && !busy) { if (locked) setAsk(true); else void run(() => upload(of, name, l)) } }
  if (!a) return null
  const n = data.length, at = open === undefined || !n ? undefined : Math.min(open, n - 1), one = at === undefined ? undefined : data[at]
  const front = (p: Shot) => p.mine ? save('photos', { id: p.id, position: Math.min(...mine.map((x) => x.position ?? 0)) - 1 }, `Portada de ${name}`, 'Portada cambiada.') : change({ op: 'portada', key: of, id: p.id }).then(() => toast('Portada cambiada para todos.'))
  const drop = (p: Shot) => p.mine ? remove('photos', p.id, `Borrar foto de ${name}`) : change({ op: 'borrar', key: of, id: p.id }).then(() => toast('Foto borrada para todos.'))
  const label = busy ? 'Guardando…' : n ? 'Añadir más fotos' : 'Añadir fotos'
  return <section className={`photos${n ? '' : ' none'}${over ? ' over' : ''}`} aria-label={`Fotos de ${name}`} onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }} onDrop={(e) => { e.preventDefault(); setOver(false); take([...e.dataTransfer.files]) }}>
    {n > 0 && <button className="cover" aria-label={`Ampliar la portada de ${name}`} onClick={() => setOpen(0)}><img src={data[0].image} alt={`${name}, portada`} /></button>}
    <div className="shots">{data.slice(1).map((p, i) => <button key={p.id} aria-label={`Ampliar la foto ${i + 2} de ${name}`} onClick={() => setOpen(i + 1)}><img src={p.thumb} alt="" /></button>)}
      {locked ? <button onClick={() => setAsk(true)}>{label}</button> : <label className="button add">{label}<input className="hidden" type="file" accept="image/*" multiple disabled={busy} aria-label={`Añadir fotos de ${name}`} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; take(l) }} /></label>}
      {locked ? !n && <small>Hace falta la clave de las fotos.</small> : !n && <small>Elige una o varias, o arrástralas aquí.{(all || shared) && ' Las verá todo el que entre.'}</small>}</div>
    {all && !shared && mine.length > 0 && <div className="note row between only-mine"><span>{mine.length === 1 ? 'Una de estas fotos solo se ve' : `${mine.length} de estas fotos solo se ven`} en este navegador.</span><button disabled={busy} onClick={() => locked ? setAsk(true) : void run(() => publish(mine.map((p) => ({ ...p, key: of }))))}>Publicar para todos</button></div>}
    {ask && <KeyDialog onClose={() => setAsk(false)} />}
    {one && at !== undefined && <Dialog title={n > 1 ? `${name}: foto ${at + 1} de ${n}` : name} onClose={() => setOpen(undefined)} wide><img className="big-shot" src={one.image} alt={`${name}, foto ${at + 1}`} />
      <div className="row between"><div className="row">{n > 1 && <><button onClick={() => setOpen((at + n - 1) % n)}>Anterior</button><button onClick={() => setOpen((at + 1) % n)}>Siguiente</button></>}</div>
        {(one.mine || !locked) && <div className="row">{data.findIndex((x) => x.mine === one.mine) !== at && <button disabled={busy} onClick={async () => { if (await run(() => front(one))) setOpen(data.findIndex((x) => x.mine === one.mine)) }}>Usar de portada</button>}<Confirm ask={one.mine && !shared ? 'Sí, borrar la foto' : 'Sí, borrarla para todos'} onYes={() => { if (n === 1) setOpen(undefined); void run(() => drop(one)) }}>Borrar foto</Confirm></div>}</div></Dialog>}
  </section>
}
/** Para las entradas que no tienen página propia: rasgos y objetos. */
export function PhotoButton({ of, name, has }: { of: string; name: string; has: boolean }) {
  const [open, set] = useState(false), { key } = useShared()
  if (!has && isShared(of) && !key) return null
  return <><button className="quiet photo-btn" aria-label={`${has ? 'Ver fotos' : 'Añadir fotos'} de ${name}`} onClick={() => set(true)}>{has ? 'Ver fotos' : 'Añadir fotos'}</button>{open && <Dialog title={name} onClose={() => set(false)} wide><Photos of={of} name={name} /></Dialog>}</>
}

/** En Ajustes: la clave y las fotos que aún no se han publicado. */
export function PhotoSettings() {
  const { key } = useShared(), { shared } = useStatus(), covers = useData<Record<string, string>>('photo.covers').data
  const [left, setLeft] = useState<Awaited<ReturnType<typeof pending>>>([]), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; pending().then((l) => { if (on) setLeft(l) }, () => {}); return () => { on = false } }, [covers])
  return <section><h2>Fotos compartidas</h2><p>Las fotos de razas, criaturas, rasgos, clases, trabajos, objetos, documentos y personajes del lore las ve todo el que entra. {shared ? 'Para cambiarlas hace falta la clave. Las de personajes y fichas también las ve todo el mundo, y las puede cambiar cualquiera.' : 'Las de tus personajes y fichas se quedan en este navegador.'}</p>
    <div className="row">{key ? <button onClick={() => { forget(); toast('Clave quitada de este navegador.') }}>Quitar la clave de este navegador</button> : <button className="primary" onClick={() => setAsk(true)}>Poner la clave</button>}
      {key && !shared && left.length > 0 && <button className="primary" disabled={busy} onClick={async () => { setBusy(true); await publish(left); setBusy(false) }}>{busy ? 'Publicando…' : left.length === 1 ? 'Publicar una foto guardada aquí' : `Publicar ${left.length} fotos guardadas aquí`}</button>}</div>
    {ask && <KeyDialog onClose={() => setAsk(false)} />}</section>
}
