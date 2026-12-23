import '@fontsource/caveat/500.css'
import '@fontsource/caveat/600.css'
import '@fontsource/caveat/700.css'
import '@fontsource/im-fell-english-sc/400.css'
import '../mapa/mapa.css'
import { useEffect, useRef, useState } from 'react'
import { call, changed, type Row, save, toast, useData } from '../api'
import * as mapa from '../mapa'
import { PLACE } from '../lugares'
import { go, Load } from '../ui'

const placed = (l: Row[]): mapa.Place[] => l.filter((e) => e.map_json).map((e) => ({ id: e.id, name: e.name, map: e.map_json }))

/** El mapa interactivo. `id` centra un lugar; `sub` «colocar» espera a que se toque su sitio. */
export default function WorldMap({ id, sub }: { id?: string; sub?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const { data: list, error } = useData<Row[]>('list', { table: 'entities', where: { kind: 'lugar' } })
  const [tap, setTap] = useState<mapa.Tap | null>(null)
  const [up, setUp] = useState(false)
  const latest = useRef(list); latest.current = list
  const placing = sub === 'colocar' ? list?.find((e) => e.id === id) : undefined
  const { data: stored } = useData<unknown>('map.get')
  const now = useRef(stored); now.current = stored
  const ok = !!list && stored !== undefined
  useEffect(() => {
    if (!ok || !box.current) return
    const off = mapa.mount(box.current, {
      data: now.current, places: placed(latest.current!), onTap: setTap,
      save: (data, base) => call('map.save', { data, base }).then(changed, (e: Error) => toast(e.message, true)),
      onPlaces: async (l) => { for (const x of l) await save('entities', { id: x.id, name: x.name, map_json: x.map }, `Mover ${x.name} en el mapa`) },
      onPlace: (id, x, y) => {
        const e = latest.current!.find((e) => e.id === id)
        void save('entities', { id, map_json: { ...(e?.map_json ?? {}), x, y, tipo: e?.map_json?.tipo ?? 'x', oculto: undefined } }, `Situar ${e?.name} en el mapa`).then((r) => { if (r) go(`mapa/${id}`) })
      },
    })
    setUp(true)
    return () => { setUp(false); off() }
  }, [ok])
  useEffect(() => { if (up && list) { mapa.setData(stored); mapa.setPlaces(placed(list)) } }, [up, list, stored])
  useEffect(() => { if (!up) return; mapa.setPlacing(placing?.id ?? null); if (id && !placing) mapa.showPlace(id) }, [up, id, placing?.id])
  const e = tap?.place ? list?.find((x) => x.id === tap.place) : undefined
  const create = async () => {
    const r = await save('entities', { kind: 'lugar', name: tap!.name, map_json: { ...(tap!.i === null ? {} : { i: tap!.i }), x: tap!.x, y: tap!.y, tipo: tap!.tipo } }, `Crear ${tap!.name}`)
    if (r) go(`mundo/${r.id}`)
  }
  return <div className="map-wrap"><h1 className="sr">Mapa del Mundo Conocido</h1><div ref={box} className="map-box" />
    {!ok && <div className="page"><Load error={error} /></div>}
    {placing && <div className="map-card" role="status"><p>Toca en el mapa dónde está <b>{placing.name}</b>.</p><button onClick={() => go(`mundo/${placing.id}`)}>Cancelar</button></div>}
    {tap && !placing && <aside className="map-card" aria-label={tap.name}><div className="row between"><h2>{tap.name}</h2><button className="link" onClick={() => setTap(null)}>Cerrar</button></div><small className="muted">{PLACE[tap.tipo]}</small>{e?.summary && <p>{e.summary}</p>}
      {e ? <a className="button primary" href={`#/mundo/${e.id}`}>Abrir ficha</a> : <button className="primary" onClick={() => void create()}>Crear su ficha</button>}</aside>}
  </div>
}
