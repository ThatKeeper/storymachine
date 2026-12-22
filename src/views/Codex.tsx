import { useMemo } from 'react'
import { act, type Row, toast, useData } from '../api'
import { catalog, SOURCES } from '../catalogo'
import { beasts, type Beast, type Block, fold, genetics, LEVELS, ORDER, type Pair, type Race, races, type Skill, slug, type Species } from '../codice'
import { Block as Blk, Forum, type Post, Thread, Toc, useTop } from '../foro'
import { Empty, Load, Page, STATS } from '../ui'

function useFolder<T>(prefix: string | string[], read: (r: Row[]) => T) {
  const { data, error } = useData<Row[]>('folder', { prefix })
  // `read` es siempre una función de módulo: solo cambian los datos.
  return { data: useMemo(() => data && read(data), [data]), error }
}
export const useRaces = () => useFolder('Sistemas/Razas/', races)
export const useBeasts = () => useFolder('Sistemas/Bestiario/', beasts)
export const useGenes = () => useFolder('Sistemas/Genetica/', genetics)
export const useCatalog = () => useFolder(SOURCES, catalog)

export const Paras = ({ children }: { children: string }) => <>{children.split(/\n+/).filter((x) => x.trim()).map((p, i) => <p key={i}>{p}</p>)}</>
export const Facts = ({ rows }: { rows: Pair[] }) => <dl className="facts">{rows.map(([k, v], i) => k ? <div key={i}><dt>{k}</dt><dd>{v}</dd></div> : <p key={i}>{v}</p>)}</dl>
const Lore = ({ blocks }: { blocks: Block[] }) => <>{blocks.map((b) => <Blk key={b.id} id={b.id} title={b.title}><Paras>{b.text}</Paras></Blk>)}</>
export const Skills = ({ rows }: { rows: Skill[] }) => <ul className="skills">{rows.map((s, i) => <li key={i}>{s.name && <h3>{s.name}</h3>}{s.meta.length > 0 && <small>{s.meta.join(', ').replace(/, ([A-Z])/g, (_, c: string) => `, ${c.toLowerCase()}`)}</small>}{s.lines.map((l, j) => <p key={j} className={l.startsWith('- ') ? 'dash' : undefined}>{l.replace(/^- /, '')}</p>)}</li>)}</ul>
export const Gone = ({ what, back }: { what: string; back: string }) => <Page title={what}><Empty title="No hay ninguna ficha con ese nombre"><a href={`#/${back}`}>Ver todas</a></Empty></Page>
export const Origin = ({ doc, section }: { doc: string; section: string }) => <p><a href={`#/documentos/${doc}/${section}`}>Leer el documento original</a></p>
export function Around({ list, at, base }: { list: { slug: string; name: string }[]; at: number; base: string }) {
  const a = list[at - 1], b = list[at + 1]
  return <nav className="around" aria-label="Fichas vecinas">{a ? <a href={`#/${base}/${a.slug}`}><small>Anterior</small>{a.name}</a> : <span />}{b && <a href={`#/${base}/${b.slug}`}><small>Siguiente</small>{b.name}</a>}</nav>
}

const first = (b: Block[]) => b.find((x) => x.text.trim())?.text.replace(/\s+/g, ' ').slice(0, 260)
const many = (n: number) => (n === 1 ? '1 bloque' : `${n} bloques`)

export function Races({ id }: { id?: string }) {
  const { data, error } = useRaces()
  useTop(id)
  if (!data) return <div className="page"><Load error={error} /></div>
  const at = data.findIndex((r) => r.slug === id)
  if (id) return at < 0 ? <Gone what="Razas" back="razas" /> : <RaceView r={data[at]} nav={<Around list={data} at={at} base="razas" />} />
  const posts = data.map((r): Post => ({ key: r.slug, href: `#/razas/${r.slug}`, photo: `razas/${r.slug}`, title: r.name, lead: r.epithet, text: first(r.lore), group: r.group, tags: [r.group, ...STATS.filter((s) => r.stats.some((x) => x.startsWith('+') && x.includes(s)))], foot: r.stats.map((s) => s.replace(/\.$/, '')).join(', ').replaceAll('???, ???', 'Desconocidas'), count: many(r.lore.length + r.builds.length) }))
  return <Page title="Razas" intro={`Quién habita Arkenadia: ${data.length} pueblos, con su historia, su cuerpo y lo que saben construir.`}>
    <Forum posts={posts} groups={ORDER} filters={[{ name: 'Quién la juega', all: 'Todas', values: ORDER }, { name: 'Bono', all: 'Cualquier bono', values: STATS }]} none="Ninguna raza coincide" /></Page>
}
function RaceView({ r, nav }: { r: Race; nav: React.ReactNode }) {
  return <Thread back={['razas', 'Razas']} photo={`razas/${r.slug}`} title={r.name} lead={r.epithet} tags={[r.group]} side={<>
    <Blk title="Estadísticas"><ul className="bonus">{r.stats.map((s, i) => { const m = /^([+-]\d+) (.*?)\.?$/.exec(s); return <li key={i}>{m ? <><b>{m[1].replace('-', '−')}</b>{m[2]}</> : s === '???' ? 'Desconocida' : s}</li> })}</ul></Blk>
    <Blk title="Habilidades"><Skills rows={r.skills} /></Blk>
    <Blk title="Volumen y peso"><Facts rows={r.size} /></Blk>
    {(r.base || r.notes.length > 0) && <Blk title="Notas">{r.base && <p>Variante de <a href={`#/razas/${r.base.slug}`}>{r.base.name}</a>.</p>}{r.notes.map((n) => <p key={n}>{n}</p>)}</Blk>}</>}>
    <Toc items={[...r.lore.map((b): [string, string] => [b.id, b.title]), ...(r.builds.length ? [['estructuras', 'Estructuras'] as [string, string]] : [])]} />
    <Lore blocks={r.lore} />
    {r.builds.length > 0 && <Blk id="estructuras" title="Estructuras" note={`${r.builds.length}`}>{r.builds.map((b) => <details key={b.name} className="build"><summary><strong>{b.name}</strong><small>{b.facts.find(([k]) => k === 'Disponible')?.[1]}</small></summary><Paras>{b.text}</Paras><Facts rows={b.facts} /></details>)}</Blk>}
    <Origin doc={r.doc} section={r.section} />{nav}</Thread>
}

const TAMES = ['Pasiva', 'Agresiva', 'Inexistente']
const tameText = (t: string) => t === 'Inexistente' ? 'No se puede domar' : t === 'Sin datos' ? 'Doma sin datos' : `Doma ${t.toLowerCase()}`
const level = (b: Beast) => `Dificultad ${LEVELS[b.level].toLowerCase()}`
export function Bestiary({ id, sub }: { id?: string; sub?: string }) {
  const { data, error } = useBeasts()
  useTop(id)
  if (!data) return <div className="page"><Load error={error} /></div>
  const at = data.findIndex((s) => s.slug === id)
  if (id) return at < 0 ? <Gone what="Bestiario" back="bestiario" /> : <BeastView s={data[at]} n={Math.min(data[at].forms.length, Math.max(1, Number(sub) || 1)) - 1} nav={<Around list={data} at={at} base="bestiario" />} />
  const tag = (b: Beast) => [level(b), tameText(b.tame)]
  const post = (s: Species): Post => ({ key: s.slug, href: `#/bestiario/${s.slug}`, photo: `bestiario/${s.slug}`, title: s.name, text: first(s.forms[0].lore), tags: [...new Set(s.forms.flatMap(tag))], sets: s.forms.map(tag), foot: s.forms.map((f) => (f.stage === '???' || !f.stage ? 'Etapa única' : f.stage)).join(', '), count: s.forms.length === 1 ? '1 etapa' : `${s.forms.length} etapas` })
  return <Page title="Bestiario" intro={`${data.length} especies en ${data.reduce((n, s) => n + s.forms.length, 0)} etapas de vida, con sus dados, habilidades y doma.`}>
    <Forum posts={data.map(post)} filters={[{ name: 'Dificultad', all: 'Toda dificultad', values: LEVELS.map((l) => `Dificultad ${l.toLowerCase()}`) }, { name: 'Doma', all: 'Toda doma', values: TAMES.map(tameText) }]} none="Ninguna criatura coincide" /></Page>
}
function BeastView({ s, n, nav }: { s: Species; n: number; nav: React.ReactNode }) {
  const b = s.forms[n], all = useBeasts().data ?? []
  const roll = async (k: string, x: string) => { const r = await act('roll', { expression: x, sheet_id: '', stats: {}, label: `${k} de ${s.name}` }); if (r) toast(`${k} de ${s.name}: ${r.total} (${x})`) }
  // Las etapas que nombra el documento se enlazan solo si existen en el bestiario.
  const link = (t: string) => { const k = fold(t).split(/[\s-]+/), sp = all.find((x) => fold(x.name) === k[0]), i = sp ? sp.forms.findIndex((f) => { const g = fold(f.stage); return k.slice(1).every((w) => g.includes(w.slice(0, 5))) }) : -1; return sp && k.length > 1 && i >= 0 ? <a href={`#/bestiario/${sp.slug}/${i + 1}`}>{t}</a> : t }
  return <Thread photo={`bestiario/${s.slug}`} back={['bestiario', 'Bestiario']} title={s.name} tags={[level(b), tameText(b.tame)]} side={<>
    <Blk title="Tamaño y peso"><Facts rows={b.size} /></Blk>
    <Blk title="Trato"><Facts rows={[...(b.stage ? [['Etapa', b.stage === '???' ? 'Desconocida' : b.stage] as Pair] : []), ...(b.threat ? [['Amenaza', b.threat] as Pair] : []), ['Doma', b.tame], ['Montura', b.mount || 'No se indica']]} /></Blk>
    <Blk title="Magias">{b.magic.length ? <ul className="plain-list">{b.magic.map((m) => <li key={m}>{m}</li>)}</ul> : <p className="muted">No se indican.</p>}</Blk>
    {(b.from || b.to) && <Blk title="Evolución">{b.from && <p>Antes: {link(b.from)}</p>}{b.to && b.to.split('\n').map((t, i) => { const m = /^(Victoria|Derrota): (.*)$/.exec(t); return <p key={i}>{m ? <>{m[1]}: {link(m[2])}</> : i === 0 && t.length < 40 ? <>{t.startsWith('Incapaz') ? '' : 'Después: '}{link(t)}</> : t}</p> })}</Blk>}</>}>
    {s.forms.length > 1 && <div className="tabs stages" role="tablist" aria-label="Etapa de vida">{s.forms.map((f, i) => <a key={i} role="tab" aria-selected={i === n} href={`#/bestiario/${s.slug}/${i + 1}`}>{f.stage}</a>)}</div>}
    <ul className="throws" aria-label="Dados">{b.dice.map(([k, v]) => <li key={k}><button onClick={() => void roll(k, v)} aria-label={`Tirar ${k}: ${v}`}><b>{v.replace(/\s*\+\s*/, ' + ')}</b><span>{k}</span></button></li>)}</ul>
    <Lore blocks={b.lore} /><Blk title="Habilidades" note={`${b.skills.length}`}><Skills rows={b.skills} /></Blk><Origin doc={b.doc} section={b.section} />{nav}</Thread>
}

const KIND = ['Anómalo', 'Basal', 'Corporal'], SIGN = ['Negativo', 'Positivo']
export function Genetics({ id = 'rasgos' }: { id?: string }) {
  const { data, error } = useGenes()
  if (!data) return <div className="page"><Load error={error} /></div>
  const birth = data.rules.findIndex((r) => r.title === 'Nacimiento genético')
  const show = (rs: Block[]) => <article className="lore rules-text">{rs.map((r) => <Blk key={r.id} id={r.id} title={r.title}><Paras>{r.text.replace(/^\| (T\d) \| /gm, '$1: ')}</Paras></Blk>)}</article>
  const group = (t: number, good: boolean) => `Tier ${t}: ${data.tiers[`${t}${good ? '+' : '-'}`]}`
  const posts = data.traits.map((t): Post => ({ key: t.name + t.good, photo: `genetica/${slug(t.name)}-${t.good ? 'positivo' : 'negativo'}`, title: t.name, lead: t.about, tags: [t.good ? 'Positivo' : 'Negativo', `Tier ${t.tier}`, t.kind], group: group(t.tier, t.good), body: <span className="effect">{t.effect.split('\n').map((l, i) => <span key={i}>{l}</span>)}</span>, foot: t.good ? `Cuesta ${t.tier} PR` : `Da ${t.tier} PR`, count: t.both ? 'positivo y negativo' : undefined }))
  return <Page title="Genética" intro="Rasgos de nacimiento. Los negativos dan Puntos de Rasgo; los positivos los gastan.">
    <div className="tabs" role="tablist">{[['rasgos', 'Rasgos'], ['reglas', 'Cómo funciona'], ['nacimiento', 'Descendencia']].map(([k, t]) => <a key={k} role="tab" aria-selected={id === k} href={`#/genetica/${k}`}>{t}</a>)}</div>
    {id === 'reglas' ? show(data.rules.slice(0, birth)) : id === 'nacimiento' ? show(data.rules.slice(birth))
      : <Forum posts={posts} groups={[1, 2, 3].flatMap((t) => [group(t, false), group(t, true)])} filters={[{ name: 'Signo', all: `Todos ${data.traits.length}`, values: SIGN }, { name: 'Tier', all: 'Todo tier', values: ['Tier 1', 'Tier 2', 'Tier 3'] }, { name: 'Categoría', all: 'Toda categoría', values: KIND }]} none="Ningún rasgo coincide" />}
  </Page>
}
