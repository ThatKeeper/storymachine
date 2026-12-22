import { useState } from 'react'
import { act, type Row, useData } from '../api'
import { go, Load, Status, useCalendar } from '../ui'
import { useBeasts, useGenes, useRaces } from './Codex'

const at = (deg: number, r: number) => { const a = ((deg - 90) * Math.PI) / 180; return [300 + r * Math.cos(a), 300 + r * Math.sin(a)].map((x) => x.toFixed(2)).join(' ') }
/** Arco de `a` a `b` grados. En la mitad inferior se traza al revés para que el texto no quede boca abajo. */
const arc = (a: number, b: number, r: number) => { const m = (a + b) / 2, low = m > 90 && m < 270; return low ? `M${at(b, r)}A${r} ${r} 0 0 0 ${at(a, r)}` : `M${at(a, r)}A${r} ${r} 0 0 1 ${at(b, r)}` }
const wedge = (a: number, b: number, r: number, R: number) => `M${at(a, R)}A${R} ${R} 0 0 1 ${at(b, R)}L${at(b, r)}A${r} ${r} 0 0 0 ${at(a, r)}Z`
const lower = (m: number) => m > 90 && m < 270

/** El año de Arkenadia: 16 meses de 30 días, una marca por día y un punto por suceso con fecha. */
function Wheel({ events }: { events: Row[] }) {
  const cal = useCalendar()
  const [on, setOn] = useState<number>()
  if (!cal) return null
  const day = (d: number) => ((d % cal.year) + cal.year) % cal.year
  const count = cal.months.map((_, i) => events.filter((e) => Math.floor(day(e.day) / 30) === i).length)
  const m = on === undefined ? undefined : cal.months[on]
  const seasons = [...new Set(cal.months.map((x) => x.season))]
  return <svg className="wheel" viewBox="0 0 600 600" role="group" aria-label="El año de Arkenadia" onMouseLeave={() => setOn(undefined)}>
    <circle className="days" key="dias" cx="300" cy="300" r="286" pathLength={cal.year} transform="rotate(-90 300 300)" />
    <circle className="rim" cx="300" cy="300" r="274" /><circle className="rim" cx="300" cy="300" r="176" /><circle className="rim faint" cx="300" cy="300" r="140" />
    {cal.months.map((x, i) => { const a = i * 22.5, b = a + 22.5, mid = a + 11.25, low = lower(mid); return <a key={x.name} href="#/cronologia" className={on === i ? 'month on' : 'month'} aria-label={`${x.name}, ${x.season.toLowerCase()}, consagrado a ${x.biday}${count[i] ? `, ${count[i]} sucesos` : ''}`} onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(undefined)}>
      <path className="cell" d={wedge(a, b, 176, 274)} /><path id={`m${i}`} d={arc(a, b, low ? 246 : 235)} fill="none" /><path id={`g${i}`} d={arc(a, b, low ? 210 : 200)} fill="none" />
      <text className="m-name"><textPath href={`#m${i}`} startOffset="50%">{x.name}</textPath></text><text className="m-god"><textPath href={`#g${i}`} startOffset="50%">{x.biday}</textPath></text></a> })}
    {seasons.map((s, i) => { const a = i * 90, mid = a + 45; return <g key={s} className={m?.season === s ? 'season on' : 'season'}><path className="cut" d={`M${at(a, 140)}L${at(a, 292)}`} /><path id={`s${i}`} d={arc(a, a + 90, lower(mid) ? 163 : 153)} fill="none" /><text><textPath href={`#s${i}`} startOffset="50%">{s}</textPath></text></g> })}
    {events.map((e) => <circle key={e.id} className="event" r="5" cx={at((day(e.day) + 0.5) * (360 / cal.year), 286).split(' ')[0]} cy={at((day(e.day) + 0.5) * (360 / cal.year), 286).split(' ')[1]}><title>{e.title}</title></circle>)}
    <text className="hub-name" x="300" y="296">{m ? m.name : `${cal.months.length} meses`}</text><text className="hub-line" x="300" y="326">{m ? `Consagrado a ${m.biday}` : `${cal.year} días`}</text>{m && on !== undefined && count[on] > 0 && <text className="hub-line" x="300" y="350">{count[on]} {count[on] === 1 ? 'suceso' : 'sucesos'}</text>}
  </svg>
}

export function Home() {
  const { data: h, error } = useData('home')
  const races = useRaces().data, beasts = useBeasts().data, genes = useGenes().data, cast = useData<Row[]>('characters').data
  if (!h) return <div className="page"><Load error={error} /></div>
  const last = h.scenes[0], people = cast?.filter((c) => !c.lore).length
  const doors: [string, string, string, number | undefined][] = [['personajes', 'Personajes', 'Fichas, tramas y ramas', people], ['razas', 'Razas', 'Pueblos, cuerpos y costumbres', races?.length], ['bestiario', 'Bestiario', 'Criaturas, dados y doma', beasts?.length], ['genetica', 'Genética', 'Rasgos de nacimiento', genes?.traits.length]]
  return <div className="page home">
    <section className="front"><Wheel events={h.events} />
      <div><h1>Arkenadia</h1><p className="lead">El archivo del mundo y la mesa donde se juega.</p>
        <ul className="doors">{doors.map(([k, t, d, n]) => <li key={k}><a href={`#/${k}`}><strong>{t}</strong><span>{d}</span><b>{n ?? ''}</b></a></li>)}</ul></div></section>
    <div className="home-grid">
      <section className="continue">{last ? <>
        <h2>Sigue donde lo dejaste</h2>
        <button className="resume" onClick={() => go(`escritura/${last.id}`)}><strong>{last.title}</strong><small>{last.story}</small><span className="read">{last.tail ? `…${last.tail}` : 'La escena está en blanco.'}</span></button>
        {h.scenes.slice(1).map((s: Row) => <a className="line" key={s.id} href={`#/escritura/${s.id}`}>{s.title}<small>{s.story}</small></a>)}</> : <>
        <h2>Empieza una historia</h2>
        <p>Crea una historia con su primera escena. Se guarda sola mientras escribes.</p>
        <button className="primary" onClick={() => void newStory()}>Escribir la primera escena</button></>}
      </section>
      <section><h2>Pendiente de ti</h2>
        <a className="line" href="#/bandeja">Propuestas del lore por revisar<b>{h.proposals}</b></a>
        <a className="line" href="#/contradicciones">Contradicciones abiertas<b>{h.contradictions}</b></a>
        <a className="line" href="#/discord">Mensajes esperando al staff<b>{h.discord}</b></a>
      </section>
      <section><h2>Personajes</h2>
        {h.characters.map((c: Row) => <a className={`line edge ${c.status}`} key={c.id} href={`#/personajes/${c.id}`}>{c.name}<Status s={c.status} /></a>)}
        {!h.characters.length && <p className="muted">Aún no has creado ninguno. <a href="#/personajes/nuevo">Crea el primero</a>.</p>}
      </section>
      <section><h2>Encuentros abiertos</h2>
        {h.encounters.map((c: Row) => <a className="line" key={c.id} href={`#/combate/${c.id}`}>{c.title}</a>)}
        {!h.encounters.length && <p className="muted">Ninguno. <a href="#/combate">Prepara un combate</a>.</p>}
      </section>
    </div>
  </div>
}
export async function newStory() {
  const s = await act('save', { table: 'stories', row: { title: 'Historia nueva' }, label: 'Crear historia' })
  const c = s && await act('save', { table: 'chapters', row: { story_id: s.id, title: 'Capítulo 1' }, label: 'Crear capítulo' })
  const e = c && await act('save', { table: 'scenes', row: { chapter_id: c.id, title: 'Escena 1' }, label: 'Crear escena' })
  if (e) go(`escritura/${e.id}`)
}
