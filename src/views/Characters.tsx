import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { act, call, flushAll, remove, type Row, save, toast, useData, useDraft } from '../api'
import { type Held, jobRow, jobText } from '../catalogo'
import { seal, stale } from '../equipo'
import { fold, ORDER, type Race } from '../codice'
import { die, discordSheet, type Gene, geneNotes, pickDefaults, portrait, pr, raceBonus, sign, slots, tidy, toGene } from '../ficha'
import { lorePhoto } from '../compartidas'
import { Block, Thread } from '../foro'
import { CardPhoto, Cover, Photos, useCovers } from '../fotos'
import { morph, useTween } from '../motion'
import { Confirm, Dialog, Empty, go, Load, Meter, Num, Page, Pick, Saved, STATS, Status, Text } from '../ui'
import { Board } from './Board'
import { Source } from './Canon'
import { Skills, useGenes, useRaces } from './Codex'
import { FinalDice, Worn } from './Gear'
import { JobPicker } from './Jobs'
import { Obtained } from './Obtained'
import { canonOpts, Knows, Memories, Profile, Relations } from './World'

/** El sello de un personaje: sus seis estadísticas dibujadas como una gema. */
export function Seal({ stats, names }: { stats?: Record<string, number>; names?: boolean }) {
  const v = STATS.map((s) => Math.max(0, stats?.[s] ?? 0)), top = Math.max(20, Math.ceil(Math.max(...v) / 10) * 10)
  const r = useTween(v.map((x) => 10 + (68 * x) / top), 700)
  const at = (i: number, d: number) => { const a = (i * 60 - 90) * (Math.PI / 180); return [d * Math.cos(a), d * Math.sin(a)] }
  const ring = (d: number) => STATS.map((_, i) => at(i, d).map((x) => x.toFixed(1)).join()).join(' ')
  return <svg className="seal" viewBox={names ? '-118 -104 236 208' : '-86 -92 172 184'} role="img" aria-label={stats ? STATS.map((s, i) => `${s} ${v[i]}`).join(', ') : 'Sin hoja'}>
    {[78, 52, 26].map((d) => <polygon key={d} className="ring" points={ring(d)} />)}{STATS.map((s, i) => { const [x, y] = at(i, 78); return <line key={s} className="ring" x2={x} y2={y} /> })}
    {stats && <><polygon className="gem" points={r.map((d, i) => at(i, d).join()).join(' ')} />{r.map((d, i) => { const [x, y] = at(i, d); return <path key={i} className="facet" d={`M${x} ${y - 4}l4 4-4 4-4-4z`} /> })}</>}
    {names && STATS.map((s, i) => { const [x, y] = at(i, 90); return <text key={s} x={x} y={y + 4} textAnchor={Math.abs(x) < 5 ? 'middle' : x > 0 ? 'start' : 'end'}>{s.slice(0, 3)}</text> })}
  </svg>
}
const Face = ({ image, stats, name }: { image?: string; stats?: Record<string, number>; name: string }) => image ? <img src={image} alt={`Retrato de ${name}`} /> : <Seal stats={stats} />

export function Characters({ id, sub }: { id?: string; sub?: string }) {
  const { data, error } = useData<Row[]>('characters')
  const [q, setQ] = useState(''), covers = useCovers()
  if (id === 'nuevo') return <Create />
  if (!data) return <div className="page"><Load error={error} /></div>
  if (id) return <Character key={id} id={id} tab={sub} />
  const mine = data.filter((c) => !c.lore), lore = data.filter((c) => c.lore)
  const rows = mine.filter((c) => fold([c.name, c.race, ...(c.classes ?? [])].join(' ')).includes(fold(q)))
  return <Page title="Personajes" intro="Cada uno con su ficha, su trama y lo que sabe del mundo." actions={<a className="button primary" href="#/personajes/nuevo">Crear personaje</a>}>
    {mine.length > 5 && <div className="toolbar"><input aria-label="Filtrar personajes" placeholder="Nombre, raza o clase" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
    {!mine.length ? <div className="first"><Seal stats={{ Fuerza: 14, Constitución: 11, Inteligencia: 17, Arcano: 20, Carisma: 9, Destreza: 13 }} names /><div><h2>Aún no has creado a nadie</h2><p>El creador sigue la ficha de Arkenadia paso a paso: identidad, raza, clase, genética e historia.</p><a className="button primary" href="#/personajes/nuevo">Crear el primero</a><p className="muted">Los del lore se aceptan en la <a href="#/bandeja">bandeja de revisión</a> y quedan aparte.</p></div></div>
      : <ul className="cast">{rows.map((c, i) => <li key={c.id} style={{ '--i': Math.min(i, 12) } as React.CSSProperties}><a href={`#/personajes/${c.id}`}><span className="frame" style={{ viewTransitionName: `r-${c.id}` }}><Face image={c.image} stats={c.total} name={c.name} /></span><strong>{c.name}</strong><span>{[c.race, c.classes?.join(' y ')].filter(Boolean).join(', ') || c.occupation || 'Sin ficha de rol'}</span>{c.sheet_id && <small>Nivel {c.level}, {c.hp} de vida</small>}</a></li>)}
        <li className="new"><a href="#/personajes/nuevo"><span className="frame"><span aria-hidden="true">+</span></span><strong>Crear personaje</strong></a></li></ul>}
    {mine.length > 0 && !rows.length && <p className="muted">Ningún personaje coincide con «{q}».</p>}
    {lore.length > 0 && <section className="lore-cast"><h2>Personajes del lore</h2><p className="muted">Salen de tus documentos. Solo tienen lo que allí se cuenta de ellos.</p><ul className="forum">{lore.map((c) => <li key={c.id}><a className={`post edge ${c.status}`} href={`#/personajes/${c.id}`}><Cover src={covers(lorePhoto(c).photo, lorePhoto(c).was)} /><strong className="post-title">{c.name}</strong><span className="cut">{c.summary}</span></a>{!covers(lorePhoto(c).photo, lorePhoto(c).was) && <CardPhoto of={lorePhoto(c).photo} name={c.name} />}</li>)}</ul></section>}
  </Page>
}

/* ---------- Creación ---------- */
type New = { name: string; age: string; jobs: Held[]; personality: string; biography: string; image: string; race: string; picks: string[]; class_id: string; genes: Gene[] }
const blank: New = { name: '', age: '', jobs: [], personality: '', biography: '', image: '', race: '', picks: [], class_id: '', genes: [] }
const KEY = 'personaje-nuevo'
const kept = (): New => { try { return { ...blank, ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') } } catch { return blank } }
const STEPS = ['Identidad', 'Raza', 'Clase', 'Genética', 'Historia', 'Ficha']

function Create() {
  const [d, setD] = useState<New>(kept)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const races = useRaces().data, classes = useData<Row[]>('list', { table: 'classes', where: { base: 1 } }).data, rules = useData('rules.get').data?.definition_json
  const passives = useData<Row[]>('list', { table: 'class_tiers', where: { tier: 0 } }).data
  const set = (p: Partial<New>) => setD((x) => ({ ...x, ...p }))
  const top = useRef<HTMLHeadingElement>(null)
  // Lo que llevas escrito sobrevive a una recarga hasta que creas el personaje.
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(d)) } catch { /* sin espacio: solo se pierde el borrador */ } }, [d])
  useCentred('.steps [aria-current]', step)
  if (!races || !classes || !passives || !rules) return <div className="page"><Load /></div>
  const race = races.find((r) => r.slug === d.race), s = slots(race), rb = raceBonus(s, d.picks), cl = classes.find((c) => c.id === d.class_id), pas = passives.find((t) => t.class_id === d.class_id)
  const base = rules.personaje.stat_inicial as number
  const total = Object.fromEntries(STATS.map((k) => [k, base + (rb[k] ?? 0) + (pas?.bonuses_json[k] ?? 0) + d.genes.reduce((n, g) => n + (g.bonuses[k] ?? 0), 0)]))
  const hp = total['Constitución'] * Math.min(...d.genes.map((g) => g.life ?? Infinity), rules.personaje.vida_por_constitucion)
  const open = s.filter((_, i) => !d.picks[i]).length
  const to = (n: number) => { morph(() => setStep(n), Math.sign(n - step)); document.getElementById('contenido')?.scrollTo({ top: 0 }); top.current?.focus({ preventScroll: true }) }
  const done = [d.name.trim(), race && !open, cl, d.genes.length, d.personality || d.biography, false]
  const missing = [!d.name.trim() && 'un nombre', !race && 'una raza', race && open > 0 && 'repartir los bonos de raza', !cl && 'una clase inicial'].filter(Boolean)
  const create = async () => {
    setBusy(true)
    const id = await act<string>('character.create', { ...d, ...jobRow(d.jobs), race: race?.name ?? '', race_json: rb, genes_json: d.genes, image: d.image || null }, `${d.name.trim()} ya forma parte de Arkenadia.`)
    setBusy(false)
    if (id) { try { sessionStorage.removeItem(KEY) } catch { /* nada que limpiar */ } go(`personajes/${id}`) }
  }
  const body: ReactNode[] = [
    <div className="forge-id"><PortraitField image={d.image} onChange={(image) => set({ image })} /><div><Text label="Nombre" value={d.name} onChange={(name) => set({ name })} /><Text label="Edad" value={d.age} onChange={(age) => set({ age })} /><h3>A qué se dedica</h3><JobPicker jobs={d.jobs} onChange={(jobs) => set({ jobs })} /></div></div>,
    <RacePicker races={races} slug={d.race} picks={d.picks} onChange={(race, picks) => set({ race, picks })} />,
    <><p className="muted">Todo personaje empieza en nivel 0 con una clase base y su pasiva. Podrá tomar otra clase principal en los niveles 5, 10, 15 y 20, y solo subclases de las que tenga.</p><ul className="vows">{classes.map((c) => { const p = passives.find((t) => t.class_id === c.id); return <li key={c.id}><button aria-pressed={c.id === d.class_id} onClick={() => set({ class_id: c.id === d.class_id ? '' : c.id })}><strong>{c.name}</strong><small>{[...new Set(c.stats_json)].join(' y ')}</small><span>{c.description}</span>{p && <span className="vow"><b>Pasiva</b>{p.body}</span>}</button></li> })}</ul></>,
    <GenePicker genes={d.genes} race={race} onChange={(genes) => set({ genes })} />,
    <><Text label="Personalidad" rows={6} value={d.personality} onChange={(personality) => set({ personality })} /><Text label="Historia" rows={14} value={d.biography} hint="Después podrás desplegarla en bloques desde la pestaña Trama." onChange={(biography) => set({ biography })} /></>,
    <div className="review"><Seal stats={total} names /><div><dl className="facts">{[['Raza', race?.name], ['Clase', cl?.name], ['Edad', d.age], ['Trabajo', jobText(jobRow(d.jobs))], ['Nivel', '0 de 20'], ['Vida', String(hp)], ['Genética', d.genes.map((g) => g.name).join(', ') || 'Sin rasgos']].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || 'Sin definir'}</dd></div>)}</dl>
      <ul className="tally">{STATS.map((k) => <li key={k}><b>{die(base, total[k] - base)}</b>{k}</li>)}</ul></div></div>,
  ]
  return <div className="page forge"><header className="folio-head"><a href="#/personajes">Personajes</a><h1>{d.name.trim() || 'Nuevo personaje'}</h1><p>{[race?.name, cl?.name].filter(Boolean).join(', ') || 'Su ficha empieza en blanco.'}</p></header>
    <ol className="steps">{STEPS.map((t, i) => <li key={t}><button aria-current={i === step ? 'step' : undefined} className={done[i] ? 'done' : ''} onClick={() => to(i)}>{t}{i === step && <i className="mark" />}</button></li>)}</ol>
    <section className="forge-step"><h2 id="paso" ref={top} tabIndex={-1}>{STEPS[step]}{step === 3 && <small> opcional</small>}</h2>{body[step]}</section>
    <footer className="forge-bar"><div className="gist"><Seal stats={total} /><span><strong>{hp}</strong> de vida</span>{step === 5 && missing.length > 0 && <span className="muted">Falta {missing.join(', ').replace(/, ([^,]*)$/, ' y $1')}.</span>}</div>
      <div className="row">{step > 0 && <button className="quiet" onClick={() => to(step - 1)}>Volver</button>}{step < 5 ? <button className="primary" onClick={() => to(step + 1)}>Seguir con {STEPS[step + 1].toLowerCase()}</button> : <button className="primary" disabled={!d.name.trim() || busy} onClick={() => void create()}>{busy ? 'Creando…' : 'Crear personaje'}</button>}</div></footer>
  </div>
}

/** En pantallas estrechas la pestaña elegida se lleva al centro de su tira. */
function useCentred(sel: string, on: unknown) { useEffect(() => { const n = document.querySelector<HTMLElement>(sel), p = n?.closest<HTMLElement>('.steps, .tabs'); if (n && p) p.scrollTo({ left: n.offsetLeft - (p.clientWidth - n.offsetWidth) / 2 }) }, [sel, on]) }

function PortraitField({ image, onChange, stats, name = '' }: { image?: string; onChange: (i: string) => void; stats?: Record<string, number>; name?: string }) {
  const take = async (f?: File | null) => { if (!f) return; try { onChange(await portrait(f)) } catch (e) { toast((e as Error).message, true) } }
  const [over, setOver] = useState(false)
  return <div className="portrait"><label className={over ? 'frame over' : 'frame'} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]) }}>
    <Face image={image} stats={stats} name={name} /><span className="ask">{image ? 'Cambiar retrato' : 'Añadir retrato'}</span><input className="hidden" type="file" accept="image/*" aria-label={image ? 'Cambiar retrato' : 'Añadir retrato'} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = '' }} /></label>
    {image && <button className="quiet" onClick={() => onChange('')}>Quitar retrato</button>}</div>
}

export function RacePicker({ races, slug, picks, onChange }: { races: Race[]; slug: string; picks: string[]; onChange: (slug: string, picks: string[]) => void }) {
  const r = races.find((x) => x.slug === slug), s = slots(r), covers = useCovers()
  return <div className="choose"><div className="choose-list" role="group" aria-label="Razas">{ORDER.map((g) => <div key={g}><h3>{g}</h3>{races.filter((x) => x.group === g).map((x) => <button key={x.slug} aria-pressed={x.slug === slug} onClick={() => onChange(x.slug, pickDefaults(slots(x)))}><strong>{x.name}</strong><small>{x.stats.map((t) => t.replace(/\.$/, '')).join(', ').replaceAll('???, ???', 'Desconocidas')}</small></button>)}</div>)}</div>
    <div className="choose-one">{!r ? <Empty title="Elige una raza">Verás aquí sus bonos y habilidades.</Empty> : <div key={r.slug} className="plate reveal"><Cover src={covers(`razas/${r.slug}`)} /><h3 className="plate-name">{r.name}</h3><p className="read">{r.epithet}</p>
      {s.length > 0 && <><h2>Bonos</h2><ul className="picks">{s.map((x, i) => <li key={i}><b>{sign(x.amount)}</b>{x.options.length === 1 ? x.options[0] : <select aria-label={x.text} value={picks[i] ?? ''} onChange={(e) => onChange(slug, s.map((_, j) => j === i ? e.target.value : picks[j] ?? ''))}><option value="">Elige estadística</option>{x.options.filter((o) => !x.exclude || o !== picks[0]).map((o) => <option key={o}>{o}</option>)}</select>}</li>)}</ul></>}
      {r.notes.map((n) => <p key={n} className="note">{n}</p>)}
      <h2>Habilidades</h2><Skills rows={r.skills} /><p><a href={`#/razas/${r.slug}`}>Leer todo sobre {r.name}</a></p></div>}</div></div>
}

const KIND = ['Anómalo', 'Basal', 'Corporal']
export function GenePicker({ genes, race, onChange }: { genes: Gene[]; race?: Race; onChange: (g: Gene[]) => void }) {
  const data = useGenes().data
  if (!data) return <Load />
  const total = pr(genes), notes = geneNotes(genes, race)
  // Un rasgo positivo y uno negativo por categoría: elegir otro sustituye al anterior.
  const pick = (g: Gene) => onChange(genes.some((x) => x.name === g.name) ? genes.filter((x) => x.name !== g.name) : [...genes.filter((x) => x.kind !== g.kind || x.good !== g.good), g])
  return <div className="genes"><div className="balance-pr"><div><b>{sign(total)}</b><span>Puntos de Rasgo</span></div><p className="muted">Los rasgos negativos dan puntos y los positivos los gastan. Puedes llevar uno de cada por categoría.</p>{notes.length > 0 && <ul className="warnings">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}</div>
    {KIND.map((k) => <section key={k}><h3>{k}</h3><div className="gene-cols">{[false, true].map((good) => <div key={String(good)} role="group" aria-label={`${k}, ${good ? 'positivos' : 'negativos'}`}><h4>{good ? 'Positivos' : 'Negativos'}</h4>{data.traits.filter((t) => t.kind === k && t.good === good).map((t) => <button key={t.name} className={good ? 'gene gain' : 'gene loss'} aria-pressed={genes.some((x) => x.name === t.name)} onClick={() => pick(toGene(t))}><b>{good ? `−${t.tier}` : `+${t.tier}`}</b><strong>{t.name}</strong><span>{t.effect}</span></button>)}</div>)}</div></section>)}</div>
}

/* ---------- Página del personaje ---------- */
const TABS: [string, string][] = [['hoja', 'Hoja'], ['obtenido', 'Obtenido'], ['trama', 'Trama'], ['perfil', 'Perfil'], ['sabe', 'Qué sabe'], ['recuerdos', 'Recuerdos'], ['relaciones', 'Relaciones']]
function Character({ id, tab = 'hoja' }: { id: string; tab?: string }) {
  const rows = useData<Row[]>('list', { table: 'entities', where: { id } }).data
  const profile = useData<Row[]>('list', { table: 'profiles', where: { character_id: id } }).data, sheet = useData<Row[]>('list', { table: 'sheets', where: { character_id: id } }).data, face = useData<Row[]>('list', { table: 'portraits', where: { character_id: id } }).data
  const sid = sheet?.[0]?.id, view = useData(sid ? 'sheet.view' : null, { id: sid }).data
  useCentred('.hero-page [aria-selected=true]', `${tab}${!!view}`)
  const old = sheet?.[0] && stale(sheet[0].gear_json) ? sheet[0] : undefined
  useEffect(() => { if (old) void act('save', { table: 'sheets', row: { id: old.id, gear_json: old.gear_json.map(seal) }, label: 'Recalcular equipo' }) }, [old?.id])
  if (!rows || !profile || !sheet || !face || (sid && !view)) return <div className="page"><Load /></div>
  const e = rows[0], p = profile[0]
  if (!e) return <Page title="Personaje"><Empty title="Este personaje ya no existe"><a href="#/personajes">Ver todos</a></Empty></Page>
  if (e.lore) return <Lore e={e} kept={!!sheet.length || !!face.length} />
  const at = TABS.some(([k]) => k === tab) ? tab : 'hoja', cls = [...new Set<string>(view?.owned.map((t: Row) => t.class_name) ?? [])]
  const setFace = (image: string) => image ? void save('portraits', { ...(face[0] ? { id: face[0].id } : { character_id: id }), image }, `Retrato de ${e.name}`) : void remove('portraits', face[0].id, `Quitar retrato de ${e.name}`)
  const discord = async () => {
    // Lo que se ve puede ir un instante por detrás de lo que se acaba de escribir.
    await flushAll()
    const [now, [me], [about]] = await Promise.all([call<Row>('sheet.view', { id: sid }), call<Row[]>('list', { table: 'entities', where: { id } }), call<Row[]>('list', { table: 'profiles', where: { character_id: id } })])
    const title = `Ficha de ${me.name}`, old = (await act<Row[]>('list', { table: 'discord_posts', where: { title } }))?.[0]
    const r = await act('discord.save', { ...(old ? { id: old.id } : {}), title, content: discordSheet(me, about, now) }, 'Ficha repartida en mensajes.')
    if (r) go(`discord/${r.id}`)
  }
  return <div className={`page hero-page on-${at}`}>
    <header className="hero"><div style={{ viewTransitionName: `r-${id}` }} className="hero-face"><PortraitField image={face[0]?.image} stats={view?.total} name={e.name} onChange={setFace} /></div>
      <div className="hero-name"><a href="#/personajes">Personajes</a><h1>{e.name}</h1><p>{[p?.race, cls.join(' y '), jobText(p)].filter(Boolean).join(', ') || e.summary}</p>
        {view && <div className="hero-level"><span>Nivel <b>{view.sheet.level}</b></span><Meter value={view.sheet.xp} max={view.next_xp ?? view.sheet.xp} label={`${view.sheet.xp} de ${view.next_xp ?? view.sheet.xp} de experiencia`} /><span><b>{view.hp}</b> de vida</span></div>}</div>
      <div className="hero-acts"><Status s={e.status} />{view && <button onClick={() => void discord()}>Preparar para Discord</button>}<Confirm ask="Borrar personaje y sus datos" onYes={() => { void remove('entities', id, `Borrar ${e.name}`); go('personajes') }}>Borrar</Confirm></div></header>
    <div className="tabs" role="tablist">{TABS.map(([k, t]) => <a role="tab" key={k} aria-selected={at === k} href={`#/personajes/${id}/${k}`}>{t}{at === k && <i className="mark" />}</a>)}</div>
    <div className="tab-body">
      {at === 'hoja' && (view ? <Sheet row={sheet[0]} v={view} name={e.name} profile={p} /> : <Empty title={`${e.name} no tiene hoja de rol`}><p>La hoja guarda estadísticas, clases, genética e inventario.</p><button className="primary" onClick={() => void act('sheet.create', { character_id: id })}>Crear hoja de nivel 0</button></Empty>)}
      {at === 'obtenido' && (view ? <Obtained row={sheet[0]} v={view} name={e.name} /> : <Empty title={`${e.name} no tiene hoja de rol`}><p>Los objetos, escaramuzas y magias se guardan con su hoja.</p><button className="primary" onClick={() => void act('sheet.create', { character_id: id })}>Crear hoja de nivel 0</button></Empty>)}
      {at === 'trama' && <Board who={id} name={e.name} />}
      {at === 'perfil' && <About e={e} />}
      {at === 'sabe' && <Knows id={id} name={e.name} />}{at === 'recuerdos' && <Memories id={id} />}{at === 'relaciones' && <Relations id={id} name={e.name} />}</div>
  </div>
}
/** Un personaje de los documentos: solo se lee lo que cuentan de él. */
function Lore({ e, kept }: { e: Row; kept: boolean }) {
  return <Thread {...lorePhoto(e)} back={['personajes', 'Personajes']} title={e.name} lead={e.aliases_json.join(', ')} tags={['Personaje del lore']}>
    <Block title="Lo que se sabe"><p className="pre">{e.summary.replace(/_([^_]+)_/g, '«$1»') || 'Los documentos solo lo nombran.'}</p><p><Source id={e.section_id} /></p></Block>
    <div className="row lore-acts"><Status s={e.status} /><Confirm ask="Sí, darle hoja, trama y perfil" onYes={() => void save('entities', { id: e.id, lore: 0 }, `Jugar con ${e.name}`, `${e.name} ya es uno de tus personajes.`)}>Pasarlo a mis personajes</Confirm></div>
    {kept && <p className="muted">Lo que le añadiste antes sigue guardado y volverá a verse si lo pasas a tus personajes.</p>}</Thread>
}
function About({ e }: { e: Row }) {
  const { draft, set, state } = useDraft('entities', e, `Editar ${e.name}`)
  return <div className="cols wide-left"><div><Photos of={`mundo/${e.id}`} name={e.name} /><Text label="Resumen" rows={3} value={draft.summary} onChange={(v) => set({ summary: v })} /><Profile id={e.id} name={e.name} /><Text label="Notas del autor" rows={5} value={draft.notes} onChange={(v) => set({ notes: v })} /></div>
    <aside><Saved s={state} /><Text label="Nombre" value={draft.name} onChange={(v) => set({ name: v })} /><Text label="También conocido como" hint="Separa los nombres con comas." value={draft.aliases_json.join(', ')} onChange={(v) => set({ aliases_json: v.split(',').map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1) })} />
      <Pick label="Estado" value={draft.status} options={canonOpts} onChange={(v) => set({ status: v })} /><label className="check"><input type="checkbox" checked={!!draft.private} onChange={(x) => set({ private: x.target.checked ? 1 : 0 })} />Privada: no enviar a Claude</label></aside></div>
}

/* ---------- Hoja ---------- */
function Sheet({ row, v, name, profile }: { row: Row; v: Row; name: string; profile?: Row }) {
  const { draft, set, state, flush } = useDraft('sheets', row, 'Hoja de rol')
  const rules = useData('rules.get').data?.definition_json.personaje, races = useRaces().data ?? []
  const [pick, setPick] = useState<number>()
  const [edit, setEdit] = useState<'raza' | 'genes'>()
  const race = races.find((r) => fold(r.name) === fold((profile?.race ?? '').trim())), genes = draft.genes_json as Gene[]
  // El bono se adelanta a lo que el núcleo confirmará al guardar.
  const bonus = Object.fromEntries(STATS.map((s) => [s, v.bonus[s] + (draft.bonuses_json[s] ?? 0) - (v.sheet.bonuses_json[s] ?? 0)]))
  const start = rules?.stat_inicial ?? 5, max = rules?.nivel_maximo ?? 20, points = draft.level * (rules?.puntos_por_nivel ?? 6), spent = STATS.reduce((n, s) => n + draft.stats_json[s] - start, 0)
  const roll = async (s: string) => { const r = await act('roll', { expression: die(draft.stats_json[s], bonus[s], v.dice[s]), sheet_id: '', stats: {}, label: `${s} de ${name}` }); if (r) toast(`${s}: ${r.total} (${die(draft.stats_json[s], bonus[s], v.dice[s])})`) }
  const put = (k: 'stats_json' | 'bonuses_json', s: string, n: number) => { if (Number.isFinite(n)) set({ [k]: { ...draft[k], [s]: Math.trunc(n) } }) }
  const by = (k: string) => draft.powers_json.filter((p: Row) => p.kind === k).map((p: Row) => p.name).join(', ')
  const got = [['Objetos', draft.items_json.filter((i: Row) => i.name).map((i: Row) => (i.qty > 1 ? `${i.name} (${i.qty})` : i.name)).join(', ')], ['Escaramuzas', by('escaramuza')], ['Magias', by('magia')], ['Réquiems', by('requiem')], ['Otros', by('otro')]].filter(([, x]) => x)
  const gn = geneNotes(genes, race), ready = v.next_xp != null && draft.xp >= v.next_xp && draft.level < max
  const levels = Array.from({ length: Math.max(draft.level, ...v.owned.map((t: Row) => t.level)) + 1 }, (_, i) => i)
  return <><div className="row between sheet-top"><div className="points"><span>{spent <= points ? <><b>{points - spent}</b> {points - spent === 1 ? 'punto' : 'puntos'} por repartir</> : <><b className="warn">{spent - points}</b> puntos de más</>}</span>{points > 0 && <Meter value={spent} max={points} label={`${spent} de ${points} puntos repartidos`} />}</div><Saved s={state} /></div>
    {v.warnings.length > 0 && <ul className="warnings">{v.warnings.map((w: string) => <li key={w}>{w}</li>)}</ul>}
    <FinalDice draft={draft} v={{ ...v, bonus }} name={name} />
    <ul className="attrs">{STATS.map((s) => { const parts = [[v.sheet.race_json[s], 'raza'], [v.class_bonus[s], 'clases'], [v.gene_bonus[s], 'genética'], [v.item_bonus[s], 'objetos'], [v.gear_bonus[s], 'equipo']].filter(([n]) => n); return <li key={s}><h3>{s}</h3><button className="die" disabled={draft.stats_json[s] < 1} onClick={() => void roll(s)} aria-label={`Tirar ${die(draft.stats_json[s], bonus[s], v.dice[s])} de ${s}`}><b key={draft.stats_json[s]}>1d{draft.stats_json[s]}</b>{(bonus[s] !== 0 || v.dice[s]) && <span key={`${bonus[s]}${v.dice[s]}`} className={v.dice[s] ? 'plus-die' : undefined}>{bonus[s] !== 0 && sign(bonus[s])}{v.dice[s] && `+${tidy(v.dice[s])}`}</span>}</button>
      <div className="step"><button aria-label={`Quitar un punto de ${s}`} disabled={draft.stats_json[s] <= 1} onClick={() => put('stats_json', s, draft.stats_json[s] - 1)}>−</button><input type="number" aria-label={`${s} base`} min={1} value={draft.stats_json[s]} onChange={(e) => put('stats_json', s, e.target.valueAsNumber)} /><button aria-label={`Añadir un punto a ${s}`} onClick={() => put('stats_json', s, draft.stats_json[s] + 1)}>+</button></div>
      <small>{parts.map(([n, t]) => `${sign(n)} ${t}`).concat((v.class_dice[s] as Row[]).map((d) => `+${d.text} ${d.from}`)).join(', ') || 'Sin bonos'}</small><label className="other">Otros<input type="number" aria-label={`${s}, otros bonos`} value={draft.bonuses_json[s] ?? 0} onChange={(e) => put('bonuses_json', s, e.target.valueAsNumber)} /></label></li> })}</ul>
    <div className="sheet-cols"><section><div className="row between"><h2>Camino</h2><div className="row"><button onClick={() => setPick(draft.level)}>Añadir clase o tier</button></div></div>
      <div className="climb"><Num label="Nivel" min={0} max={max} value={draft.level} onChange={(n) => set({ level: Math.min(max, Math.max(0, n)) })} /><Num label="Experiencia" min={0} value={draft.xp} onChange={(n) => set({ xp: Math.max(0, n) })} />{v.next_xp != null && (ready ? <button className="primary" onClick={() => { set({ level: draft.level + 1 }); void flush() }}>Subir a nivel {draft.level + 1}</button> : <small>Nivel {draft.level + 1} a los {v.next_xp.toLocaleString('es')}</small>)}</div>
      <ol className="path">{levels.map((l) => { const own = v.owned.filter((t: Row) => t.level === l); return <li key={l} className={own.length ? 'taken' : ''}><span className="rung">{l}</span><div>{own.map((t: Row) => <details key={t.link_id} className="tier"><summary><strong>{t.class_name}: {t.name}</strong><small>{t.tier ? `Tier ${t.tier}` : 'Pasiva'}{t.action && `, acción ${t.action.toLowerCase()}`}{t.cooldown ? `, recarga ${t.cooldown}` : ''}</small></summary><p className="pre">{t.body}</p><button className="quiet" onClick={() => void remove('sheet_tiers', t.link_id, `Quitar ${t.name}`)}>Quitar</button></details>)}{!own.length && <button className="slot" onClick={() => setPick(l)}>{!l ? 'Elegir clase inicial' : v.main_levels.includes(l) ? 'Elegir clase principal, subclase o tier' : 'Elegir tier o subclase'}</button>}</div></li> })}</ol></section>
      <div><section><div className="row between"><h2>Raza</h2><button className="quiet" onClick={() => setEdit('raza')}>{race ? 'Cambiar' : 'Elegir'}</button></div>{race ? <><p><a href={`#/razas/${race.slug}`}>{race.name}</a> <span className="muted">{race.epithet}</span></p><Skills rows={race.skills} /></> : <p className="muted">{profile?.race || 'Sin raza elegida.'}</p>}</section>
        <section><div className="row between"><h2>Genética</h2><button className="quiet" onClick={() => setEdit('genes')}>{genes.length ? 'Cambiar' : 'Elegir rasgos'}</button></div>{genes.length ? <><ul className="gene-list">{[...genes].sort((a, b) => +a.good - +b.good).map((g) => <li key={g.name} className={g.good ? 'gain' : 'loss'}><strong>{g.name}</strong><small>{g.kind}, {g.good ? `−${g.tier}` : `+${g.tier}`} PR</small><p>{g.effect}</p></li>)}</ul><p className="muted">Total: {sign(pr(genes))} PR.</p></> : <p className="muted">Nació sin rasgos.</p>}{gn.length > 0 && <ul className="warnings">{gn.map((n) => <li key={n}>{n}</li>)}</ul>}</section>
        <Worn gear={draft.gear_json} stats={draft.stats_json} v={{ ...v, bonus }} name={name} id={row.character_id} />
        <section><div className="row between"><h2>Obtenido</h2><a href={`#/personajes/${row.character_id}/obtenido`}>Abrir</a></div>{got.length ? <ul className="plain-list">{got.map(([k, x]) => <li key={k}><b>{k}</b>: {x}</li>)}</ul> : <p className="muted">Sin objetos, escaramuzas ni magias todavía.</p>}</section></div></div>
    <Text label="Notas de rol" rows={3} value={draft.notes} onChange={(x) => set({ notes: x })} />
    {pick !== undefined && <TierPicker v={v} sheet={row.id} level={pick} onClose={() => setPick(undefined)} />}
    {edit === 'raza' && <RaceDialog races={races} race={race} profile={profile} row={row} name={name} onClose={() => setEdit(undefined)} />}
    {edit === 'genes' && <Dialog title="Rasgos de nacimiento" onClose={() => { void flush(); setEdit(undefined) }} wide><GenePicker genes={genes} race={race} onChange={(g) => set({ genes_json: g })} /></Dialog>}</>
}
function RaceDialog({ races, race, profile, row, name, onClose }: { races: Race[]; race?: Race; profile?: Row; row: Row; name: string; onClose: () => void }) {
  const [slug, setSlug] = useState(race?.slug ?? ''), [picks, setPicks] = useState(() => pickDefaults(slots(race)))
  const r = races.find((x) => x.slug === slug), s = slots(r)
  return <Dialog title={`Raza de ${name}`} onClose={onClose} wide><RacePicker races={races} slug={slug} picks={picks} onChange={(a, b) => { setSlug(a); setPicks(b) }} />
    <div className="dialog-foot"><button className="primary" disabled={!r || s.some((_, i) => !picks[i])} onClick={async () => { if (await act('save.many', { label: `Raza de ${name}`, rows: [{ table: 'profiles', row: { ...(profile ? { id: profile.id } : { character_id: row.character_id }), race: r!.name } }, { table: 'sheets', row: { id: row.id, race_json: raceBonus(s, picks) } }] }, `${name}: ${r!.name}.`)) onClose() }}>Guardar raza</button></div></Dialog>
}
function TierPicker({ v, sheet, level, onClose }: { v: Row; sheet: string; level: number; onClose: () => void }) {
  const [only, setOnly] = useState(false), [q, setQ] = useState('')
  // Solo se ofrece lo que el núcleo aceptará en este nivel.
  const main = v.main_levels.includes(level), taken = v.owned.find((t: Row) => t.base && !t.tier && t.level === level)
  const fits = (x: Row) => x.tier.base ? x.tier.tier > 0 || (main && !taken) : !x.main || (x.since != null && x.since <= level)
  const mine = v.owned.filter((t: Row) => t.base && !t.tier && t.level <= level).map((t: Row) => t.class_name).join(' y ')
  const list = v.main_levels.join(', ').replace(/, (\d+)$/, ' y $1')
  const rows = useMemo(() => v.available.filter((x: Row) => fits(x) && (!only || !x.missing.length) && fold(`${x.tier.class_name} ${x.tier.name}`).includes(fold(q))), [v, only, q, level])
  return <Dialog title={`Nivel ${level}: clase o tier`} onClose={onClose} wide><div className="toolbar"><input aria-label="Filtrar clases" placeholder="Clase o habilidad" value={q} onChange={(e) => setQ(e.target.value)} /><label className="check"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />Solo las que ya cumplo</label></div>
    <p className="muted">{taken ? `En este nivel ya tomó ${taken.class_name} como clase principal.` : main ? 'En este nivel puede tomar una clase principal.' : `Las clases principales se toman en los niveles ${list}.`} {mine ? `Las subclases que ves son las de ${mine}.` : 'Las subclases aparecen cuando tenga su clase principal.'}</p>
    {!rows.length && <p className="muted">Ninguna coincide.</p>}<ul className="index">{rows.map(({ tier: t, missing: m }: Row) => <li key={t.id}><button onClick={async () => { if (await save('sheet_tiers', { sheet_id: sheet, tier_id: t.id, level }, `Añadir ${t.name}`, `${t.name} añadido.`)) onClose() }}><strong>{t.class_name}: {t.name}</strong><small>{t.tier ? `Tier ${t.tier}` : t.base ? 'Clase principal' : 'Subclase'}</small><span>{t.body.split('\n').slice(t.tier ? 1 : 0).join(' ')}</span><small className={m.length ? 'warn' : 'good'}>{m.length ? `Falta ${m.join(' y ')}` : 'Cumples los requisitos'}</small></button></li>)}</ul></Dialog>
}
