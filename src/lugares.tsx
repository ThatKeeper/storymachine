// Lugares del mundo: su sitio en el mapa, un recorte alrededor y lo que tienen cerca.
import { useState } from 'react'
import { type Row, save, useData } from './api'
import { Forum, type Post } from './foro'
import { lorePhoto } from './compartidas'
import art from './mapa/mapa.webp'
import { Dialog, go, Load, Page, Status, Text } from './ui'

/** Medidas del mundo en unidades de mapa. */
const W = 2400, H = 1848
export const PLACE: Record<string, string> = { c: 'Reino o región', s: 'Mar', r: 'Zona', x: 'Lugar menor', n: 'Nota' }
const OFF = 'Sin situar'

/** Trozo del mapa centrado en un punto. */
export function Crop({ x, y, zoom = 4 }: { x: number; y: number; zoom?: number }) {
  // En los bordes el recorte se para y es la marca la que se desplaza.
  const cut = (v: number) => Math.min(1, Math.max(0, (v * zoom - .5) / (zoom - 1)))
  const fx = x / W, fy = y / H, px = cut(fx), py = cut(fy)
  return <span className="crop" aria-hidden="true" style={{ backgroundImage: `url(${art})`, backgroundSize: `${zoom * 100}% auto`, backgroundPosition: `${px * 100}% ${py * 100}%` }}><i style={{ left: `${(fx * zoom - px * (zoom - 1)) * 100}%`, top: `${(fy * zoom - py * (zoom - 1)) * 100}%` }} /></span>
}

export function Places() {
  const { data, error } = useData<Row[]>('list', { table: 'entities', where: { kind: 'lugar' } })
  const [add, setAdd] = useState<Row>()
  if (!data) return <div className="page"><Load error={error} /></div>
  const tag = (e: Row) => e.map_json && !e.map_json.oculto ? PLACE[e.map_json.tipo] ?? PLACE.x : OFF
  const order = Object.values(PLACE).concat(OFF)
  return <Page title="Ubicaciones" intro="Los lugares del Mapa del Mundo Conocido y los que añadas tú. Cada uno tiene su ficha." actions={<><button onClick={() => setAdd({ name: '', summary: '' })}>Crear ubicación</button><a className="button primary" href="#/mapa">Abrir el mapa</a></>}>
    <Forum filters={[{ name: 'Tipo de lugar', all: `Todo ${data.length}`, values: order.filter((t) => data.some((e) => tag(e) === t)) }]} none="Ninguna ubicación coincide"
      posts={[...data].sort((a, b) => order.indexOf(tag(a)) - order.indexOf(tag(b)) || a.name.localeCompare(b.name, 'es')).map((e): Post => ({ key: e.id, href: `#/mundo/${e.id}`, ...lorePhoto(e), title: e.name, lead: e.aliases_json.join(', '), text: e.summary, tags: [tag(e)], edge: e.status, foot: <Status s={e.status} />, top: tag(e) === OFF ? undefined : <Crop x={e.map_json.x} y={e.map_json.y} zoom={e.map_json.tipo === 'c' || e.map_json.tipo === 's' ? 3.2 : 5} /> }))} />
    {add && <Dialog title="Ubicación nueva" onClose={() => setAdd(undefined)}><Text label="Nombre" value={add.name} onChange={(v) => setAdd({ ...add, name: v })} /><Text label="Resumen" rows={3} value={add.summary} onChange={(v) => setAdd({ ...add, summary: v })} />
      <button className="primary" onClick={async () => { const r = await save('entities', { ...add, kind: 'lugar' }, `Crear ${add.name}`); if (r) { setAdd(undefined); go(`mundo/${r.id}`) } }}>Crear ubicación</button></Dialog>}
  </Page>
}

/** En la ficha de un lugar: dónde está y qué tiene alrededor. */
export function PlaceOnMap({ e }: { e: Row }) {
  const all = useData<Row[]>('list', { table: 'entities', where: { kind: 'lugar' } }).data ?? []
  const m = e.map_json && !e.map_json.oculto ? e.map_json : null
  if (!m) return <section className="on-map"><h2>En el mapa</h2><p className="muted">Este lugar aún no tiene sitio en el mapa.</p><a className="button" href={`#/mapa/${e.id}/colocar`}>Colocar en el mapa</a></section>
  const near = all.filter((x) => x.id !== e.id && x.map_json && !x.map_json.oculto).map((x) => ({ x, d: Math.hypot(x.map_json.x - m.x, x.map_json.y - m.y) })).sort((a, b) => a.d - b.d).slice(0, 5)
  return <section className="on-map"><h2>En el mapa</h2><a href={`#/mapa/${e.id}`} aria-label={`Ver ${e.name} en el mapa`}><Crop x={m.x} y={m.y} zoom={3} /></a>
    <p className="muted">{PLACE[m.tipo] ?? PLACE.x}. Cerca: {near.map(({ x }, i) => <span key={x.id}>{i > 0 && ', '}<a href={`#/mundo/${x.id}`}>{x.name}</a></span>)}</p>
    <div className="row"><a className="button" href={`#/mapa/${e.id}`}>Ver en el mapa</a><a className="button" href={`#/mapa/${e.id}/colocar`}>Cambiar de sitio</a><button onClick={() => void save('entities', { id: e.id, map_json: Number.isInteger(m.i) ? { ...m, oculto: true } : null }, `Quitar ${e.name} del mapa`)}>Quitar del mapa</button></div></section>
}
