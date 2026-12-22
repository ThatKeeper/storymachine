import { act, type Row, useData } from '../api'
import { go, Load, Page, Status, useCalendar } from '../ui'

export function Home() {
  const { data: h, error } = useData('home')
  const cal = useCalendar()
  if (!h || !cal) return <div className="page"><Load error={error} /></div>
  const last = h.scenes[0]
  const byMonth = cal.months.map((_, i) => h.events.filter((e: Row) => Math.floor((((e.day % cal.year) + cal.year) % cal.year) / 30) === i))
  return <Page title="Arkenadia">
    <section className="year" aria-label="El año de Arkenadia">
      {cal.months.map((m, i) => <button key={m.name} className={`month ${m.season.toLowerCase()}`} onClick={() => go('cronologia')} title={`${m.name}, consagrado a ${m.biday}`}>
        <span className="m-name">{m.name}</span><span className="m-god">{m.biday}</span>
        <span className="m-events">{byMonth[i].length ? `${byMonth[i].length} ${byMonth[i].length === 1 ? 'suceso' : 'sucesos'}` : ''}</span></button>)}
    </section>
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
        {h.characters.map((c: Row) => <a className={`line edge ${c.status}`} key={c.id} href={`#/mundo/${c.id}`}>{c.name}<Status s={c.status} /></a>)}
        {!h.characters.length && <p className="muted">Aún no hay ninguno. Acepta los del lore en la bandeja o <a href="#/mundo">crea uno</a>.</p>}
      </section>
      <section><h2>Encuentros abiertos</h2>
        {h.encounters.map((c: Row) => <a className="line" key={c.id} href={`#/combate/${c.id}`}>{c.title}</a>)}
        {!h.encounters.length && <p className="muted">Ninguno. <a href="#/combate">Prepara un combate</a>.</p>}
      </section>
    </div>
  </Page>
}
export async function newStory() {
  const s = await act('save', { table: 'stories', row: { title: 'Historia nueva' }, label: 'Crear historia' })
  const c = s && await act('save', { table: 'chapters', row: { story_id: s.id, title: 'Capítulo 1' }, label: 'Crear capítulo' })
  const e = c && await act('save', { table: 'scenes', row: { chapter_id: c.id, title: 'Escena 1' }, label: 'Crear escena' })
  if (e) go(`escritura/${e.id}`)
}
