// El foro: todo el códice se recorre igual, como publicaciones en bloque con etiquetas, y se abre en hilos de bloques.
import { type ReactNode, useEffect, useState } from 'react'
import { fold } from './codice'
import { CardPhoto, Cover, PhotoButton, Photos, useCovers } from './fotos'
import { Empty } from './ui'

export type Post = { key: string; href?: string; title: string; lead?: string; text?: string; tags: string[]; /** Etiquetas que solo valen juntas (una etapa de una criatura). */ sets?: string[][]; foot?: ReactNode; count?: string; group?: string; edge?: string; action?: ReactNode; /** Dirección de sus fotos. */ photo?: string; was?: string; body?: ReactNode; /** Lo que ocupa el sitio de la foto si no hay. */ top?: ReactNode }
export type Filter = { name: string; all: string; values: string[] }
const STEP = 48

export function Forum({ posts, filters = [], groups, find = 'Filtrar por nombre', none = 'Nada coincide', children }: { posts: Post[]; filters?: Filter[]; groups?: string[]; find?: string; none?: string; children?: ReactNode }) {
  const [on, setOn] = useState<Record<string, string>>({}), [q, setQ] = useState(''), [max, setMax] = useState(STEP)
  const want = Object.values(on).filter(Boolean), f = fold(q.trim())
  const rows = posts.filter((p) => (p.sets ?? [p.tags]).some((s) => want.every((w) => s.includes(w))) && (!f || fold(`${p.title} ${p.lead ?? ''} ${p.tags.join(' ')}`).includes(f)))
  const shown = rows.slice(0, max), names = groups ? groups.filter((g) => shown.some((p) => p.group === g)) : ['']
  const covers = useCovers()
  const put = (k: string, v: string) => { setOn({ ...on, [k]: v }); setMax(STEP) }
  return <><div className="toolbar forum-bar"><div className="filters">{filters.map((x) => <div key={x.name} className="chips" role="group" aria-label={x.name}><button aria-pressed={!on[x.name]} onClick={() => put(x.name, '')}>{x.all}</button>{x.values.map((v) => <button key={v} aria-pressed={on[x.name] === v} onClick={() => put(x.name, on[x.name] === v ? '' : v)}>{v}</button>)}</div>)}</div>
    <input aria-label={find} placeholder={find} value={q} onChange={(e) => { setQ(e.target.value); setMax(STEP) }} /></div>
    {!rows.length && <Empty title={none}>Cambia las etiquetas o borra el texto del filtro.</Empty>}
    {names.map((g) => <section key={g} className="forum-group">{g && <h2>{g}</h2>}<ul className="forum">{shown.filter((p) => !groups || p.group === g).map((p) => <li key={p.key}><PostView p={p} cover={covers(p.photo, p.was)} />{p.href && p.photo && !covers(p.photo, p.was) && <CardPhoto of={p.photo} name={p.title} />}</li>)}{!groups && children}</ul></section>)}
    {rows.length > max && <button className="more" onClick={() => setMax(max + STEP * 2)}>Ver más, quedan {rows.length - max}</button>}</>
}
function PostView({ p, cover }: { p: Post; cover?: string }) {
  const inside = <>{cover ? <Cover src={cover} /> : p.top}<strong className="post-title">{p.title}</strong><span className="tags">{p.tags.filter((t) => t !== p.group).map((t) => <span key={t}>{t}</span>)}</span>{p.lead && <em>{p.lead}</em>}{p.text && <span className="cut">{p.text}</span>}{p.body}{(p.foot || p.count) && <span className="post-foot"><span>{p.foot}</span>{p.count && <small>{p.count}</small>}</span>}</>
  const cls = `post${p.edge ? ` edge ${p.edge}` : ''}`
  return p.href ? <a className={cls} href={p.href}>{inside}</a> : <article className={cls}>{inside}{p.action ?? (p.photo && <PhotoButton of={p.photo} name={p.title} has={!!cover} />)}</article>
}

/** Un bloque del hilo. Se pliega para leer solo lo que interesa. */
export const Block = ({ id, title, note, children, shut }: { id?: string; title: string; note?: ReactNode; children: ReactNode; shut?: boolean }) => <details className="blk" id={id} open={!shut}><summary><h2>{title}</h2>{note && <small>{note}</small>}</summary><div className="blk-in">{children}</div></details>

/** Salta a un bloque y lo abre si estaba plegado. */
export function jump(id: string) {
  const n = document.getElementById(id)
  const d = n?.closest('details')
  if (d) d.open = true
  n?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
export const Toc = ({ items }: { items: [string, string][] }) => items.length > 1 ? <div className="toc" role="group" aria-label="Ir a un bloque">{items.map(([id, t]) => <button key={id} className="link" onClick={() => jump(id)}>{t}</button>)}</div> : null
/** Al cambiar de hilo se empieza a leer desde arriba. */
export const useTop = (k?: string) => useEffect(() => { document.getElementById('contenido')?.scrollTo(0, 0) }, [k])
export const Thread = ({ back, title, lead, tags, children, side, photo, was }: { back: [string, string]; title: string; lead?: ReactNode; tags?: string[]; children: ReactNode; side?: ReactNode; photo?: string; was?: string }) => <div className="page folio"><header className="folio-head"><a href={`#/${back[0]}`}>{back[1]}</a><h1>{title}</h1>{lead && <p>{lead}</p>}{!!tags?.length && <div className="tags">{tags.map((t) => <span key={t}>{t}</span>)}</div>}</header><div className={side ? 'folio-body' : ''}><article className="lore">{photo && <Photos key={photo} of={photo} was={was} name={title} />}{children}</article>{side && <aside className="side-blocks">{side}</aside>}</div></div>
