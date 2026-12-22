import { Fragment, useEffect, useMemo, useState } from 'react'
import { act, type Row, toast, useData } from '../api'
import { beasts, type Beast, type Block, fold, genetics, LEVELS, ORDER, type Pair, type Race, races, type Skill, type Trait } from '../codice'
import { Empty, Load, Page } from '../ui'

function useFolder<T>(name: string, read: (r: Row[]) => T) {
  const { data, error } = useData<Row[]>('folder', { prefix: `Sistemas/${name}/` })
  // `read` es siempre una función de módulo: solo cambian los datos.
  return { data: useMemo(() => data && read(data), [data]), error }
}
export const useRaces = () => useFolder('Razas', races)
export const useBeasts = () => useFolder('Bestiario', beasts)
export const useGenes = () => useFolder('Genetica', genetics)

const Paras = ({ children }: { children: string }) => <>{children.split(/\n+/).filter((x) => x.trim()).map((p, i) => <p key={i}>{p}</p>)}</>
const Facts = ({ rows }: { rows: Pair[] }) => <dl className="facts">{rows.map(([k, v], i) => k ? <div key={i}><dt>{k}</dt><dd>{v}</dd></div> : <p key={i}>{v}</p>)}</dl>
const Lore = ({ blocks }: { blocks: Block[] }) => <>{blocks.map((b) => <section key={b.id} id={b.id}><h2>{b.title}</h2><Paras>{b.text}</Paras></section>)}</>
export const Skills = ({ rows }: { rows: Skill[] }) => <ul className="skills">{rows.map((s, i) => <li key={i}>{s.name && <h3>{s.name}</h3>}{s.meta.length > 0 && <small>{s.meta.join(', ').replace(/, ([A-Z])/g, (_, c: string) => `, ${c.toLowerCase()}`)}</small>}{s.lines.map((l, j) => <p key={j} className={l.startsWith('- ') ? 'dash' : undefined}>{l.replace(/^- /, '')}</p>)}</li>)}</ul>
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
const Gone = ({ what, back }: { what: string; back: string }) => <Page title={what}><Empty title="No hay ninguna ficha con ese nombre"><a href={`#/${back}`}>Ver todas</a></Empty></Page>
const Origin = ({ doc, section }: { doc: string; section: string }) => <p><a href={`#/documentos/${doc}/${section}`}>Leer el documento original</a></p>
function Around({ list, at, base }: { list: { slug: string; name: string }[]; at: number; base: string }) {
  const a = list[at - 1], b = list[at + 1]
  return <nav className="around" aria-label="Fichas vecinas">{a ? <a href={`#/${base}/${a.slug}`}><small>Anterior</small>{a.name}</a> : <span />}{b && <a href={`#/${base}/${b.slug}`}><small>Siguiente</small>{b.name}</a>}</nav>
}
/** Al cambiar de ficha se empieza a leer desde arriba. */
const useTop = (k?: string) => useEffect(() => { document.getElementById('contenido')?.scrollTo(0, 0) }, [k])

export function Races({ id }: { id?: string }) {
  const { data, error } = useRaces()
  useTop(id)
  if (!data) return <div className="page"><Load error={error} /></div>
  const at = data.findIndex((r) => r.slug === id)
  if (id) return at < 0 ? <Gone what="Razas" back="razas" /> : <RaceView r={data[at]} nav={<Around list={data} at={at} base="razas" />} />
  return <Page title="Razas" intro={`Quién habita Arkenadia: ${data.length} pueblos, con su historia, su cuerpo y lo que saben construir.`}>
    {ORDER.map((g) => <section key={g} className="roster-group"><h2>{g}</h2><ul className="roster">{data.filter((r) => r.group === g).map((r) => <li key={r.slug}><a href={`#/razas/${r.slug}`}><strong>{r.name}</strong><span>{r.epithet}</span><small>{r.stats.map((s) => s.replace(/\.$/, '')).join(', ').replaceAll('???, ???', 'Desconocidas')}</small></a></li>)}</ul></section>)}
  </Page>
}
function RaceView({ r, nav }: { r: Race; nav: React.ReactNode }) {
  return <div className="page folio"><header className="folio-head"><a href="#/razas">Razas</a><h1>{r.name}</h1><p>{r.epithet}</p></header>
    <div className="folio-body"><article className="lore"><div className="toc" role="group" aria-label="Ir a un apartado">{r.lore.map((b) => <button key={b.id} className="link" onClick={() => jump(b.id)}>{b.title}</button>)}{r.builds.length > 0 && <button className="link" onClick={() => jump('estructuras')}>Estructuras</button>}</div>
      <Lore blocks={r.lore} />
      {r.builds.length > 0 && <section id="estructuras"><h2>Estructuras</h2>{r.builds.map((b) => <details key={b.name} className="build"><summary><strong>{b.name}</strong><small>{b.facts.find(([k]) => k === 'Disponible')?.[1]}</small></summary><Paras>{b.text}</Paras><Facts rows={b.facts} /></details>)}</section>}
      <Origin doc={r.doc} section={r.section} />{nav}</article>
      <aside className="plate"><h2>Estadísticas</h2><ul className="bonus">{r.stats.map((s, i) => { const m = /^([+-]\d+) (.*?)\.?$/.exec(s); return <li key={i}>{m ? <><b>{m[1].replace('-', '−')}</b>{m[2]}</> : s === '???' ? 'Desconocida' : s}</li> })}</ul>
        <h2>Habilidades</h2><Skills rows={r.skills} />
        <h2>Volumen y peso</h2><Facts rows={r.size} />
        {(r.base || r.notes.length > 0) && <div className="notes">{r.base && <p>Variante de <a href={`#/razas/${r.base.slug}`}>{r.base.name}</a>.</p>}{r.notes.map((n) => <p key={n}>{n}</p>)}</div>}</aside></div></div>
}

const TAMES = ['Pasiva', 'Agresiva', 'Inexistente']
const tameText = (t: string) => t === 'Inexistente' ? 'No se puede domar' : t === 'Sin datos' ? 'Doma sin datos' : `Doma ${t.toLowerCase()}`
export function Bestiary({ id, sub }: { id?: string; sub?: string }) {
  const { data, error } = useBeasts()
  const [level, setLevel] = useState(-1)
  const [tame, setTame] = useState('')
  const [q, setQ] = useState('')
  useTop(id)
  if (!data) return <div className="page"><Load error={error} /></div>
  const at = data.findIndex((s) => s.slug === id)
  if (id) return at < 0 ? <Gone what="Bestiario" back="bestiario" /> : <BeastView s={data[at]} n={Math.min(data[at].forms.length, Math.max(1, Number(sub) || 1)) - 1} nav={<Around list={data} at={at} base="bestiario" />} />
  const fits = (f: Beast) => (level < 0 || f.level === level) && (!tame || f.tame === tame)
  const rows = data.filter((s) => s.forms.some(fits) && fold(s.name).includes(fold(q)))
  return <Page title="Bestiario" intro={`${data.length} especies en ${data.reduce((n, s) => n + s.forms.length, 0)} etapas de vida, con sus dados, habilidades y doma.`}>
    <div className="toolbar"><div className="filters"><div className="chips" role="group" aria-label="Dificultad"><button aria-pressed={level < 0} onClick={() => setLevel(-1)}>Toda dificultad</button>{LEVELS.map((l, i) => <button key={l} aria-pressed={level === i} onClick={() => setLevel(i)}>{l}</button>)}</div>
      <div className="chips" role="group" aria-label="Doma"><button aria-pressed={!tame} onClick={() => setTame('')}>Toda doma</button>{TAMES.map((t) => <button key={t} aria-pressed={tame === t} onClick={() => setTame(t)}>{t}</button>)}</div></div><input aria-label="Filtrar por nombre" placeholder="Filtrar por nombre" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {!rows.length ? <Empty title="Ninguna criatura coincide">Cambia el filtro o borra el nombre.</Empty> : <div className="scroll"><table className="beasts"><thead><tr><th scope="col">Especie</th>{LEVELS.map((l) => <th key={l} scope="col">Dificultad {l.toLowerCase()}</th>)}</tr></thead>
      <tbody>{rows.map((s) => <tr key={s.slug}><th scope="row"><a href={`#/bestiario/${s.slug}`}>{s.name}</a></th>{LEVELS.map((l, i) => <td key={l}>{s.forms.map((f, n) => f.level === i && <a key={n} className={fits(f) ? '' : 'dim'} href={`#/bestiario/${s.slug}/${n + 1}`}>{f.stage === '???' || !f.stage ? 'Etapa única' : f.stage}<small>{tameText(f.tame)}</small></a>)}</td>)}</tr>)}</tbody></table></div>}
  </Page>
}
function BeastView({ s, n, nav }: { s: { slug: string; name: string; forms: Beast[] }; n: number; nav: React.ReactNode }) {
  const b = s.forms[n], all = useBeasts().data ?? []
  const roll = async (k: string, x: string) => { const r = await act('roll', { expression: x, sheet_id: '', stats: {}, label: `${k} de ${s.name}` }); if (r) toast(`${k} de ${s.name}: ${r.total} (${x})`) }
  // Las etapas que nombra el documento se enlazan solo si existen en el bestiario.
  const link = (t: string) => { const k = fold(t).split(/[\s-]+/), sp = all.find((x) => fold(x.name) === k[0]), i = sp ? sp.forms.findIndex((f) => { const g = fold(f.stage); return k.slice(1).every((w) => g.includes(w.slice(0, 5))) }) : -1; return sp && k.length > 1 && i >= 0 ? <a href={`#/bestiario/${sp.slug}/${i + 1}`}>{t}</a> : t }
  return <div className="page folio beast"><header className="folio-head"><a href="#/bestiario">Bestiario</a><h1>{s.name}</h1><p>Dificultad {LEVELS[b.level].toLowerCase()}. {tameText(b.tame)}.</p></header>
    {s.forms.length > 1 && <div className="tabs stages" role="tablist" aria-label="Etapa de vida">{s.forms.map((f, i) => <a key={i} role="tab" aria-selected={i === n} href={`#/bestiario/${s.slug}/${i + 1}`}>{f.stage}</a>)}</div>}
    <div className="folio-body"><article className="lore"><ul className="throws" aria-label="Dados">{b.dice.map(([k, v]) => <li key={k}><button onClick={() => void roll(k, v)} aria-label={`Tirar ${k}: ${v}`}><b>{v.replace(/\s*\+\s*/, ' + ')}</b><span>{k}</span></button></li>)}</ul>
      <Lore blocks={b.lore} /><section><h2>Habilidades</h2><Skills rows={b.skills} /></section><Origin doc={b.doc} section={b.section} />{nav}</article>
      <aside className="plate"><h2>Tamaño y peso</h2><Facts rows={b.size} />
        <h2>Trato</h2><Facts rows={[...(b.stage ? [['Etapa', b.stage === '???' ? 'Desconocida' : b.stage] as Pair] : []), ...(b.threat ? [['Amenaza', b.threat] as Pair] : []), ['Doma', b.tame], ['Montura', b.mount || 'No se indica']]} />
        <h2>Magias</h2>{b.magic.length ? <ul className="plain-list">{b.magic.map((m) => <li key={m}>{m}</li>)}</ul> : <p className="muted">No se indican.</p>}
        {(b.from || b.to) && <><h2>Evolución</h2>{b.from && <p>Antes: {link(b.from)}</p>}{b.to && b.to.split('\n').map((t, i) => { const m = /^(Victoria|Derrota): (.*)$/.exec(t); return <p key={i}>{m ? <>{m[1]}: {link(m[2])}</> : i === 0 && t.length < 40 ? <>{t.startsWith('Incapaz') ? '' : 'Después: '}{link(t)}</> : t}</p> })}</>}</aside></div></div>
}

const KIND = ['Anómalo', 'Basal', 'Corporal']
export function Genetics({ id = 'rasgos' }: { id?: string }) {
  const { data, error } = useGenes()
  const [kind, setKind] = useState('')
  if (!data) return <div className="page"><Load error={error} /></div>
  const birth = data.rules.findIndex((r) => r.title === 'Nacimiento genético')
  const show = (rs: Block[]) => rs.map((r) => { const H = r.id.startsWith('1:') && !r.id.includes('-0') ? 'h2' : 'h3'; return <section key={r.id}><H>{r.title}</H><Paras>{r.text.replace(/^\| (T\d) \| /gm, '$1: ')}</Paras></section> })
  const col = (t: number, good: boolean) => { const rows = data.traits.filter((x) => x.tier === t && x.good === good && (!kind || x.kind === kind)); return <div className={good ? 'gain' : 'loss'}><h3>{data.tiers[`${t}${good ? '+' : '-'}`]}<small>{good ? `Tier ${t}, cuesta ${t} PR` : `Tier ${t}, da ${t} PR`}</small></h3>{rows.length ? <ul>{rows.map((x) => <Gene key={x.name} t={x} />)}</ul> : <p className="muted">Ninguno de esta categoría.</p>}</div> }
  return <Page title="Genética" intro="Rasgos de nacimiento. Los negativos dan Puntos de Rasgo; los positivos los gastan.">
    <div className="tabs" role="tablist">{[['rasgos', 'Rasgos'], ['reglas', 'Cómo funciona'], ['nacimiento', 'Descendencia']].map(([k, t]) => <a key={k} role="tab" aria-selected={id === k} href={`#/genetica/${k}`}>{t}</a>)}</div>
    {id === 'reglas' ? <article className="lore rules-text">{show(data.rules.slice(0, birth))}</article> : id === 'nacimiento' ? <article className="lore rules-text">{show(data.rules.slice(birth))}</article> : <>
      <div className="toolbar"><div className="chips" role="group" aria-label="Categoría"><button aria-pressed={!kind} onClick={() => setKind('')}>Todos {data.traits.length}</button>{KIND.map((k) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{k} {data.traits.filter((t) => t.kind === k).length}</button>)}</div></div>
      <div className="scale"><h2>Negativos</h2><span /><h2>Positivos</h2>{[1, 2, 3].map((t) => <Fragment key={t}>{col(t, false)}<div className="tier-mark"><span>Tier</span><b>{t}</b></div>{col(t, true)}</Fragment>)}</div></>}
  </Page>
}
const Gene = ({ t }: { t: Trait }) => <li><h4>{t.name}<small>{t.kind}{t.both ? ', positivo y negativo' : ''}</small></h4><p className="effect">{t.effect.split('\n').map((l, i) => <span key={i}>{l}</span>)}</p><p className="about">{t.about}</p></li>
