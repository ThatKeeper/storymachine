import { type ReactNode, useState } from 'react'
import { type Held, type Job, JOB_STATE, type Kind, type Thing } from '../catalogo'
import { fold } from '../codice'
import { Block, Forum, type Post, Thread, useTop } from '../foro'
import { Field, Load, Page } from '../ui'
import { Facts, Gone, Origin, useCatalog } from './Codex'

const same = (a: string, b: string) => fold(a.trim()) === fold(b.trim())
const need = (s: string) => +(/T(\d)/.exec(s)?.[1] ?? 0)

/** Los tiers de un trabajo, con el camino recorrido y lo que pide el siguiente. */
function Steps({ job, at, onPick }: { job: Job; at?: number; onPick?: (n: number) => void }) {
  return <ol className="job-steps">{job.tiers.map((t) => { const got = at === undefined || t.n <= at; return <li key={t.n} className={at === undefined ? '' : got ? 'got' : t.n === at! + 1 ? 'next' : ''}>
    {onPick ? <button aria-pressed={t.n === at} aria-label={`Tier ${t.n} de ${job.name}`} onClick={() => onPick(t.n)}>{t.n}</button> : <b>{t.n}</b>}
    <div><strong>{t.name}</strong>{t.need && <small>{t.need}</small>}{(at === undefined || got) && t.perks.map((p) => p.endsWith(':') ? <h4 key={p}>{p.slice(0, -1)}</h4> : <p key={p}>{p}</p>)}</div></li> })}</ol>
}

/** Buscar, elegir y subir de tier. También admite un oficio que no esté en los documentos. */
export function JobPicker({ jobs: mine, onChange }: { jobs: Held[]; onChange: (j: Held[]) => void }) {
  const jobs = useCatalog().data?.jobs, [q, setQ] = useState('')
  const known = (n: string) => jobs?.find((j) => same(j.name, n)), has = (n: string) => mine.some((m) => same(m.name, n))
  const flip = (name: string) => { onChange(has(name) ? mine.filter((m) => !same(m.name, name)) : [...mine, { name, tier: 0 }]); setQ('') }
  const typed = q.trim(), rows = (jobs ?? []).filter((j) => fold(j.name).includes(fold(typed))), own = typed && !known(typed) && !has(typed)
  return <div className="jobs">
    {mine.length > 0 && <ul className="job-held">{mine.map((m) => { const j = known(m.name), open = j?.gigs.filter((g) => need(g.need) <= m.tier) ?? []; return <li key={m.name}><div className="row between"><strong>{m.name}</strong><button className="quiet" aria-label={`Quitar ${m.name}`} onClick={() => flip(m.name)}>Quitar</button></div>
      {j?.tiers.length ? <Steps job={j} at={m.tier} onPick={(tier) => onChange(mine.map((x) => (x === m ? { ...x, tier } : x)))} /> : null}
      {open.length > 0 && <><h4>Encargos que ya puede hacer</h4><ul className="gigs">{open.map((g) => <Work key={g.name} g={g} />)}</ul></>}
      {j ? j.state !== 'completo' && <small>{JOB_STATE[j.state]}.</small> : <small>Escrito por ti.</small>}</li> })}</ul>}
    <Field label="Trabajo">{(id) => <input id={id} value={q} autoComplete="off" placeholder="Busca un oficio o escribe el tuyo" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && typed) { e.preventDefault(); const n = known(typed)?.name ?? (own ? typed : ''); if (n && !has(n)) flip(n) } }} />}</Field>
    {!jobs ? <Load /> : <ul className="job-pick">{own && <li><button className="own" onClick={() => flip(typed)}><strong>Añadir {typed}</strong><span>Un oficio propio, sin tiers.</span></button></li>}
      {rows.map((j) => <li key={j.slug}><button aria-pressed={has(j.name)} onClick={() => flip(j.name)}><strong>{j.name}</strong><small>{JOB_STATE[j.state]}</small><span>{j.about || j.tool || j.tiers.slice(1).map((t) => t.name).join(', ')}</span></button></li>)}</ul>}
  </div>
}
const Work = ({ g }: { g: Job['gigs'][number] }) => <li><strong>{g.name}</strong><small>{g.rank}. {g.need}</small><p>{g.about}</p><Facts rows={g.facts} /></li>

export function Jobs({ id }: { id?: string }) {
  const { data, error } = useCatalog()
  useTop(id)
  if (!data) return <div className="page"><Load error={error} /></div>
  const j = data.jobs.find((x) => x.slug === id)
  if (id) {
    if (!j) return <Gone what="Trabajos" back="trabajos" />
    const makes = data.things.filter((t) => t.job === j.name)
    return <Thread photo={`trabajos/${j.slug}`} back={['trabajos', 'Trabajos']} title={j.name} tags={[JOB_STATE[j.state]]}>
      {j.about && <Block title="Descripción"><p>{j.about}</p></Block>}
      {j.state !== 'completo' && <Block title="Lo que falta"><p>{j.state === 'citado' ? 'Los documentos lo nombran, pero no traen su ficha.' : 'Los documentos no traen todos sus requisitos, bonos y encargos.'} Con el mismo formato que Artesano, su ficha aparecerá aquí al importar el documento.</p></Block>}
      {j.tiers.length > 0 && <Block title="Tiers"><Steps job={j} /></Block>}
      {j.gigs.length > 0 && <Block title="Encargos"><ul className="gigs">{j.gigs.map((g) => <Work key={g.name} g={g} />)}</ul></Block>}
      {j.tool && <Block title="Herramienta"><p>{j.tool}</p></Block>}
      {makes.length > 0 && <Block title="Lo que fabrica" note={`${makes.length}`} shut><ul className="forum">{makes.map((t) => <li key={t.slug}><article className="post"><span className="tags"><span>{t.group}</span><span>{`Tier ${t.level}`}</span></span><strong className="post-title">{t.name}</strong><Facts rows={t.facts} /></article></li>)}</ul></Block>}
      <Origin doc={j.doc} section={j.section} /></Thread>
  }
  const groups = Object.values(JOB_STATE)
  return <Page title="Trabajos" intro="Los oficios que aparecen en tus documentos, con lo que se sabe de cada uno."><Forum groups={groups} filters={[{ name: 'Estado', all: 'Todos', values: groups }]} none="Ningún trabajo coincide"
    posts={data.jobs.map((x): Post => ({ key: x.slug, href: `#/trabajos/${x.slug}`, photo: `trabajos/${x.slug}`, title: x.name, text: x.about || x.tool, group: JOB_STATE[x.state], tags: [JOB_STATE[x.state]], foot: x.tiers.slice(1).map((t) => t.name).join(', '), count: x.gigs.length ? `${x.gigs.length} encargos` : undefined }))} /></Page>
}

/* ---------- Catálogo ---------- */
export const KIND_NAME: Record<Kind, string> = { objeto: 'Objetos', escaramuza: 'Escaramuzas', magia: 'Magias', requiem: 'Réquiems', otro: 'Otros' }
export const thingPost = (t: Thing, action?: ReactNode): Post => ({ key: t.slug, photo: `catalogo/${t.slug}`, title: t.name, text: t.about, tags: [...new Set([...(action ? [] : [KIND_NAME[t.kind]]), t.group, ...(t.kind === 'requiem' ? [`Tier ${t.level}`] : t.job ? [t.job] : [])])], body: t.facts.length ? <Facts rows={t.facts} /> : undefined, foot: t.job ? `${t.job}, tier ${t.level}` : undefined, action })
export const groupsOf = (ts: Thing[]) => [...new Set(ts.map((t) => t.group))]
export function Things() {
  const { data, error } = useCatalog()
  if (!data) return <div className="page"><Load error={error} /></div>
  const objects = data.things.filter((t) => t.kind === 'objeto')
  return <Page title="Objetos y artes" intro="Todo lo que un personaje puede conseguir según tus documentos. Se añade desde su pestaña Obtenido."><Forum posts={data.things.map((t) => thingPost(t))} filters={[{ name: 'Clase de cosa', all: 'Todo', values: ['Objetos', 'Escaramuzas', 'Réquiems'] }, { name: 'Tipo de objeto', all: 'Cualquier tipo', values: groupsOf(objects) }]} /></Page>
}
