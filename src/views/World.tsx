import { useEffect, useState } from 'react'
import { fold } from '../codice'
import { act, remove, type Row, save, useData, useDraft } from '../api'
import { Confirm, DayPick, dayText, Dialog, Empty, Field, go, KINDS, Load, Num, opts, Page, Pick, Saved, STATS, Status, Text, useCalendar, useEntities } from '../ui'
import { Source } from './Canon'
import { useRaces } from './Codex'

const canonOpts: [string, string][] = [['borrador', 'Borrador'], ['canon', 'Canon'], ['rumor', 'Rumor'], ['descartado', 'Descartado']]
const KNOW: Record<string, string> = { sabe: 'Lo sabe', sospecha: 'Lo sospecha', cree_falso: 'Cree otra cosa', olvido: 'Lo olvidó', ignora: 'No lo sabe' }

export function World({ id, sub }: { id?: string; sub?: string }) {
  const { data, error } = useData<Row[]>('list', { table: 'entities' })
  const [kind, setKind] = useState('')
  const [q, setQ] = useState('')
  const [add, setAdd] = useState<Row>()
  if (!data) return <div className="page"><Load error={error} /></div>
  if (id) { const e = data.find((x) => x.id === id); return e ? <Entity key={id} e={e} tab={sub} /> : <Page title="Ficha"><Empty title="Esta ficha ya no existe"><a href="#/mundo">Volver al mundo</a></Empty></Page> }
  if (sub === 'hechos') return <Facts />
  const rows = data.filter((e) => (!kind || e.kind === kind) && (!q || (e.name + e.aliases_json.join(' ')).toLowerCase().includes(q.toLowerCase())))
  return <Page title="Fichas del mundo" intro="Personajes, deidades, lugares y todo lo que existe en Arkenadia." actions={<><a className="button" href="#/mundo//hechos">Hechos y secretos</a><button className="primary" onClick={() => setAdd({ kind: kind || 'personaje', name: '', summary: '' })}>Crear ficha</button></>}>
    <div className="toolbar"><div className="chips" role="group" aria-label="Tipo de ficha"><button aria-pressed={!kind} onClick={() => setKind('')}>Todo</button>{Object.entries(KINDS).map(([k, t]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{t} {data.filter((e) => e.kind === k).length}</button>)}</div><input aria-label="Filtrar por nombre" placeholder="Filtrar por nombre" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {!data.length ? <Empty title="El mundo está vacío">Revisa las propuestas de tu lore en la <a href="#/bandeja">bandeja</a> o crea la primera ficha.</Empty> : !rows.length ? <Empty title="Ninguna ficha coincide">Cambia el filtro.</Empty>
      : <ul className="index">{rows.map((e) => <li key={e.id} className={`edge ${e.status}`}><a href={`#/mundo/${e.id}`}><strong>{e.name}</strong><small>{KINDS[e.kind]}</small><span>{e.summary}</span><Status s={e.status} /></a></li>)}</ul>}
    {add && <Dialog title="Ficha nueva" onClose={() => setAdd(undefined)}><Pick label="Tipo" value={add.kind} options={Object.entries(KINDS)} onChange={(v) => setAdd({ ...add, kind: v })} /><Text label="Nombre" value={add.name} onChange={(v) => setAdd({ ...add, name: v })} /><Text label="Resumen" rows={3} value={add.summary} onChange={(v) => setAdd({ ...add, summary: v })} />
      <button className="primary" onClick={async () => { const r = await save('entities', add, `Crear ${add.name}`); if (r) { setAdd(undefined); go(`mundo/${r.id}`) } }}>Crear ficha</button></Dialog>}
  </Page>
}

function Entity({ e, tab = 'ficha' }: { e: Row; tab?: string }) {
  const { draft, set, state } = useDraft('entities', e, `Editar ${e.name}`)
  const isChar = ['personaje', 'deidad'].includes(e.kind)
  const tabs: [string, string][] = [['ficha', 'Ficha'], ...(isChar ? [['sabe', 'Qué sabe'], ['recuerdos', 'Recuerdos']] as [string, string][] : []), ['relaciones', 'Relaciones'], ['sucesos', 'Sucesos'], ...(e.kind === 'personaje' ? [['rol', 'Hoja de rol']] as [string, string][] : [])]
  return <Page title={draft.name || 'Sin nombre'} intro={<span className="row"><a href="#/mundo">Fichas</a><span>{KINDS[e.kind]}</span><Status s={e.status} /><Source id={e.section_id} /></span>} actions={<><Saved s={state} /><Confirm ask="Borrar ficha y sus datos" onYes={() => { void remove('entities', e.id, `Borrar ${e.name}`); go('mundo') }}>Borrar</Confirm></>}>
    <div className="tabs" role="tablist">{tabs.map(([k, t]) => <a role="tab" key={k} aria-selected={tab === k} href={`#/mundo/${e.id}/${k}`}>{t}</a>)}</div>
    {tab === 'ficha' && <div className="cols wide-left"><div>
      <Text label="Resumen" rows={4} value={draft.summary} onChange={(v) => set({ summary: v })} />
      {isChar && <Profile id={e.id} name={e.name} />}
      <Text label="Notas del autor" rows={5} value={draft.notes} onChange={(v) => set({ notes: v })} /></div>
      <aside><Text label="Nombre" value={draft.name} onChange={(v) => set({ name: v })} /><Text label="También conocido como" hint="Separa los nombres con comas." value={draft.aliases_json.join(', ')} onChange={(v) => set({ aliases_json: v.split(',').map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1) })} />
        <Pick label="Tipo" value={draft.kind} options={Object.entries(KINDS)} onChange={(v) => set({ kind: v })} /><Pick label="Estado" value={draft.status} options={canonOpts} onChange={(v) => set({ status: v })} />
        <label className="check"><input type="checkbox" checked={!!draft.private} onChange={(x) => set({ private: x.target.checked ? 1 : 0 })} />Privada: no enviar a Claude</label></aside></div>}
    {tab === 'sabe' && <Knows id={e.id} name={e.name} />}
    {tab === 'recuerdos' && <Memories id={e.id} />}
    {tab === 'relaciones' && <Relations id={e.id} name={e.name} />}
    {tab === 'sucesos' && <EntityEvents id={e.id} />}
    {tab === 'rol' && <Sheet character={e.id} />}
  </Page>
}

const PROFILE: [string, string, number][] = [['personality', 'Personalidad', 3], ['wants', 'Qué desea', 2], ['fears', 'Qué teme', 2], ['limits', 'Qué no haría nunca', 2], ['voice', 'Cómo habla', 2], ['biography', 'Historia', 6]]
function Profile({ id, name }: { id: string; name: string }) {
  const { data } = useData<Row[]>('list', { table: 'profiles', where: { character_id: id } })
  if (!data) return null
  return data[0] ? <ProfileForm row={data[0]} name={name} /> : <button onClick={() => void save('profiles', { character_id: id }, `Perfil de ${name}`)}>Añadir perfil de personaje</button>
}
function ProfileForm({ row, name }: { row: Row; name: string }) {
  const { draft, set, state } = useDraft('profiles', row, `Perfil de ${name}`)
  const races = useRaces().data ?? [], race = races.find((r) => fold(r.name) === fold(draft.race.trim()))
  return <section><div className="row between"><h2>Perfil</h2><Saved s={state} /></div><div className="cols three"><Field label="Raza">{(id) => <><input id={id} list="razas" value={draft.race} onChange={(e) => set({ race: e.target.value })} /><datalist id="razas">{races.map((r) => <option key={r.slug} value={r.name} />)}</datalist>{race && <small><a href={`#/razas/${race.slug}`}>Ver {race.name}</a>: {race.stats.join(' ')}</small>}</>}</Field>{[['age', 'Edad'], ['occupation', 'Oficio']].map(([k, l]) => <Text key={k} label={l} value={draft[k]} onChange={(v) => set({ [k]: v })} />)}</div>
    {PROFILE.map(([k, l, r]) => <Text key={k} label={l} rows={r} value={draft[k]} onChange={(v) => set({ [k]: v })} />)}</section>
}

function Knows({ id, name }: { id: string; name: string }) {
  const cal = useCalendar()
  const [day, setDay] = useState<number | null>(null)
  const branches = useData<Row[]>('list', { table: 'branches' }).data ?? []
  const [branch, setBranch] = useState('principal')
  const { data, error } = useData<Row[]>('knowledge.all', { character_id: id, day, branch })
  const others = useEntities().filter((x) => x.id !== id && ['personaje', 'deidad'].includes(x.kind))
  const [edit, setEdit] = useState<Row>()
  if (!data) return <Load error={error} />
  return <>
    <div className="toolbar"><DayPick label="Ver lo que sabe en esta fecha" value={day} onChange={setDay} />{branches.length > 1 && <Pick label="Línea temporal" value={branch} options={opts(branches)} onChange={setBranch} />}<a className="button" href="#/mundo//hechos">Gestionar hechos</a></div>
    {!data.length ? <Empty title="Aún no hay hechos">Un hecho es algo que puede saberse o ignorarse. <a href="#/mundo//hechos">Escribe el primero</a> y decide quién lo conoce.</Empty>
      : <ul className="know">{data.map(({ fact: f, knows: k }) => <li key={f.id} className={`k-${k.state}`}><div className="grow"><strong>{f.statement}</strong>{f.secret ? <small>Secreto</small> : null}
        <details><summary>¿Por qué?</summary><ol>{k.chain.map((c: Row, i: number) => <li key={i}>{c.text}{c.how && `. ${c.how}`}{c.belief && `. Cree que: ${c.belief}`}</li>)}</ol>{k.warning && <p className="warn">{k.warning}</p>}</details></div>
        <span className="k-state">{KNOW[k.state]}</span><button className="quiet" onClick={() => setEdit({ id: k.knowledge_id, character_id: id, fact_id: f.id, state: k.state === 'ignora' ? 'sabe' : k.state, told_by_id: null, how: k.chain[0].how, belief: k.chain[0].belief, day, branch_id: branch, s: f.statement })}>{k.knowledge_id ? 'Añadir cambio' : 'Decidir'}</button>{k.knowledge_id && <button className="quiet" onClick={() => void remove('knowledge', k.knowledge_id, `Quitar conocimiento de ${name}`)}>Quitar</button>}</li>)}</ul>}
    {edit && <Dialog title={`Qué sabe ${name}`} onClose={() => setEdit(undefined)}><p className="read">{edit.s}</p><Pick label="Estado" value={edit.state} options={Object.entries(KNOW).filter(([k]) => k !== 'ignora')} onChange={(v) => setEdit({ ...edit, state: v })} />
      <DayPick label="Desde cuándo (sin fecha significa desde siempre)" value={edit.day} onChange={(d) => setEdit({ ...edit, day: d })} /><Pick label="Quién se lo contó" empty="Nadie, lo averiguó" value={edit.told_by_id ?? ''} options={opts(others)} onChange={(v) => setEdit({ ...edit, told_by_id: v || null })} />
      <Text label="Cómo lo supo" value={edit.how} onChange={(v) => setEdit({ ...edit, how: v })} />{edit.state === 'cree_falso' && <Text label="Qué cree en realidad" value={edit.belief} onChange={(v) => setEdit({ ...edit, belief: v })} />}
      <button className="primary" onClick={async () => { const { s: _s, id: _i, ...r } = edit; if (await save('knowledge', r, `Conocimiento de ${name}`, `Guardado. ${edit.day == null ? '' : 'Vale desde el ' + dayText(cal, edit.day)}`)) setEdit(undefined) }}>Guardar</button></Dialog>}
  </>
}

function Facts() {
  const { data, error } = useData<Row[]>('list', { table: 'facts' })
  const events = useData<Row[]>('list', { table: 'events' }).data ?? []
  const all = useEntities()
  const [edit, setEdit] = useState<Row>()
  if (!data) return <div className="page"><Load error={error} /></div>
  return <Page title="Hechos y secretos" intro="Cada hecho puede ser conocido por unos y desconocido para otros." actions={<button className="primary" onClick={() => setEdit({ statement: '', truth: 'verdadero', secret: 0, status: 'borrador', event_id: null, subject_id: null })}>Escribir un hecho</button>}>
    {!data.length ? <Empty title="Sin hechos todavía">Por ejemplo: «Naytash mató a Talah». Después marca quién lo sabe y desde cuándo.</Empty>
      : <ul className="index">{data.map((f) => <li key={f.id} className={`edge ${f.status}`}><button onClick={() => setEdit(f)}><strong>{f.statement}</strong><small>{f.secret ? 'Secreto' : ''}</small><span>{[f.subject_id && all.find((x) => x.id === f.subject_id)?.name, f.event_id && events.find((x) => x.id === f.event_id)?.title].filter(Boolean).join(', ')}</span><Status s={f.status} /></button></li>)}</ul>}
    {edit && <Dialog title="Hecho" onClose={() => setEdit(undefined)}><Text label="Qué es lo que se puede saber" rows={3} value={edit.statement} onChange={(v) => setEdit({ ...edit, statement: v })} />
      <div className="cols"><Pick label="¿Es verdad en el mundo?" value={edit.truth} options={[['verdadero', 'Verdadero'], ['falso', 'Falso'], ['disputado', 'En disputa'], ['desconocido', 'Nadie lo sabe']]} onChange={(v) => setEdit({ ...edit, truth: v })} /><Pick label="Estado" value={edit.status} options={canonOpts} onChange={(v) => setEdit({ ...edit, status: v })} />
        <Pick label="Sobre quién o qué" empty="Nadie en concreto" value={edit.subject_id ?? ''} options={opts(all)} onChange={(v) => setEdit({ ...edit, subject_id: v || null })} /><Pick label="Suceso del que nace" empty="Ninguno" value={edit.event_id ?? ''} options={opts(events, 'title')} onChange={(v) => setEdit({ ...edit, event_id: v || null })} /></div>
      <label className="check"><input type="checkbox" checked={!!edit.secret} onChange={(x) => setEdit({ ...edit, secret: x.target.checked ? 1 : 0 })} />Es un secreto</label>
      <div className="row"><button className="primary" onClick={async () => { const { id, statement, truth, status, subject_id, event_id, secret } = edit; if (await save('facts', { id, statement, truth, status, subject_id, event_id, secret }, 'Hecho', 'Hecho guardado.')) setEdit(undefined) }}>Guardar hecho</button>{edit.id && <Confirm ask="Borrar hecho" onYes={() => { void remove('facts', edit.id, 'Borrar hecho'); setEdit(undefined) }}>Borrar</Confirm>}<Source id={edit.section_id} /></div></Dialog>}
  </Page>
}

function Memories({ id }: { id: string }) {
  const cal = useCalendar()
  const { data } = useData<Row[]>('list', { table: 'memories', where: { character_id: id } })
  const events = useData<Row[]>('list', { table: 'events' }).data ?? []
  const [edit, setEdit] = useState<Row>()
  if (!data) return <Load />
  return <><div className="toolbar"><p className="muted">Un recuerdo es la versión del personaje. No cambia lo que ocurrió de verdad.</p><button onClick={() => setEdit({ character_id: id, summary: '', interpretation: '', weight: 3, day: null, event_id: null })}>Añadir recuerdo</button></div>
    {!data.length ? <Empty title="Sin recuerdos">Dos personajes pueden recordar el mismo suceso de formas opuestas.</Empty> : <ul className="index">{data.map((m) => <li key={m.id} className="edge borrador"><button onClick={() => setEdit(m)}><strong>{m.summary}</strong><small>{m.day == null ? '' : dayText(cal, m.day)}</small><span>{m.interpretation}</span><small>Peso {m.weight} de 5</small></button></li>)}</ul>}
    {edit && <Dialog title="Recuerdo" onClose={() => setEdit(undefined)}><Text label="Qué recuerda" rows={3} value={edit.summary} onChange={(v) => setEdit({ ...edit, summary: v })} /><Text label="Qué significa para él o ella" rows={3} value={edit.interpretation} onChange={(v) => setEdit({ ...edit, interpretation: v })} />
      <Pick label="Suceso" empty="Ninguno registrado" value={edit.event_id ?? ''} options={opts(events, 'title')} onChange={(v) => setEdit({ ...edit, event_id: v || null })} /><DayPick label="Fecha" value={edit.day} onChange={(d) => setEdit({ ...edit, day: d })} /><Num label="Peso emocional (1 a 5)" min={1} max={5} value={edit.weight} onChange={(v) => setEdit({ ...edit, weight: v })} />
      <div className="row"><button className="primary" onClick={async () => { if (await save('memories', edit, 'Recuerdo', 'Recuerdo guardado.')) setEdit(undefined) }}>Guardar recuerdo</button>{edit.id && <Confirm ask="Borrar recuerdo" onYes={() => { void remove('memories', edit.id, 'Borrar recuerdo'); setEdit(undefined) }}>Borrar</Confirm>}</div></Dialog>}</>
}

const DIMS: [string, string][] = [['trust', 'Confianza'], ['affection', 'Afecto'], ['respect', 'Respeto'], ['fear', 'Temor']]
function Relations({ id, name }: { id: string; name: string }) {
  const all = useEntities()
  const { data } = useData<Row[]>('list', { table: 'relationships' })
  const [to, setTo] = useState('')
  if (!data) return <Load />
  const n = (x: string) => all.find((e) => e.id === x)?.name ?? '?'
  const mine = data.filter((r) => r.source_id === id), theirs = data.filter((r) => r.target_id === id)
  return <><p className="muted">Las relaciones van en una dirección: lo que {name} siente no tiene por qué ser correspondido.</p>
    <div className="row end"><Pick label="Añadir relación hacia" empty="Elige una ficha" value={to} options={opts(all.filter((x) => x.id !== id))} onChange={setTo} /><button disabled={!to} onClick={() => { void save('relationships', { source_id: id, target_id: to }, `Relación con ${n(to)}`); setTo('') }}>Añadir</button></div>
    {mine.map((r) => <Rel key={r.id} r={r} name={n(r.target_id)} />)}
    {theirs.length > 0 && <><h2>Lo que otros sienten</h2>{theirs.map((r) => <a className="line" key={r.id} href={`#/mundo/${r.source_id}/relaciones`}>{n(r.source_id)}{r.kind && `: ${r.kind}`}<small>{DIMS.map(([k, l]) => `${l} ${r[k]}`).join(', ')}</small></a>)}</>}</>
}
function Rel({ r, name }: { r: Row; name: string }) {
  const { draft, set } = useDraft('relationships', r, `Relación con ${name}`)
  return <section className="panel"><div className="row between"><h3><a href={`#/mundo/${r.target_id}`}>{name}</a></h3><button className="quiet" onClick={() => void remove('relationships', r.id, `Quitar relación con ${name}`)}>Quitar</button></div>
    <Text label="Qué relación es" value={draft.kind} placeholder="Hermana, rival, acreedor" onChange={(v) => set({ kind: v })} />
    <div className="cols four">{DIMS.map(([k, l]) => <label key={k} className="slider"><span>{l} <b>{draft[k] > 0 ? '+' : ''}{draft[k]}</b></span><input type="range" min={-5} max={5} value={draft[k]} onChange={(e) => set({ [k]: +e.target.value })} /></label>)}</div>
    <Text label="Notas" rows={2} value={draft.notes} onChange={(v) => set({ notes: v })} /></section>
}

function EntityEvents({ id }: { id: string }) {
  const cal = useCalendar()
  const ev = useData<Row[]>('timeline').data
  const parts = useData<Row[]>('list', { table: 'event_participants', where: { entity_id: id } }).data
  if (!ev || !parts) return <Load />
  const rows = ev.filter((e) => e.location_id === id || parts.some((p) => p.event_id === e.id))
  return rows.length ? <ul className="index">{rows.map((e) => <li key={e.id} className={`edge ${e.status}`}><a href="#/cronologia"><strong>{e.title}</strong><small>{e.day == null ? e.date_label : dayText(cal, e.day)}</small><span>{e.description}</span><Status s={e.status} /></a></li>)}</ul> : <Empty title="No participa en ningún suceso">Añádelo desde la <a href="#/cronologia">cronología</a>.</Empty>
}

const COINS: [string, number][] = [['platino', 1e6], ['oro', 1e4], ['plata', 100], ['cobre', 1]]
function Sheet({ character }: { character: string }) {
  const { data } = useData<Row[]>('list', { table: 'sheets', where: { character_id: character } })
  if (!data) return <Load />
  return data[0] ? <SheetForm row={data[0]} /> : <Empty title="Este personaje no tiene hoja de rol"><button className="primary" onClick={() => void act('sheet.create', { character_id: character })}>Crear hoja de nivel 0</button></Empty>
}
function SheetForm({ row }: { row: Row }) {
  const { draft, set, state } = useDraft('sheets', row, 'Hoja de rol')
  const { data: v, error } = useData('sheet.view', { id: row.id })
  const max = useData('rules.get').data?.definition_json.personaje.nivel_maximo ?? 20
  const [pick, setPick] = useState(false)
  const [money, setMoney] = useState<Record<string, number>>({})
  useEffect(() => { let m = draft.money as number; const o: Record<string, number> = {}; for (const [k, n] of COINS) { o[k] = Math.floor(m / n); m -= o[k] * n } setMoney(o) }, [draft.money])
  if (!v) return <Load error={error} />
  return <><div className="row between"><div className="vital"><strong>{v.hp}</strong> de vida <span>Nivel {draft.level}</span><span>{v.spent} de {v.points} puntos repartidos</span></div><Saved s={state} /></div>
    {v.warnings.length > 0 && <ul className="warnings">{v.warnings.map((w: string) => <li key={w}>{w}</li>)}</ul>}
    <table className="stats"><thead><tr><th>Estadística</th><th>Base</th><th>Clases</th><th>Otros</th><th>Total</th></tr></thead><tbody>{STATS.map((s) => <tr key={s}><th scope="row">{s}</th><td><input type="number" aria-label={`${s} base`} min={1} value={draft.stats_json[s]} onChange={(e) => { if (Number.isFinite(e.target.valueAsNumber)) set({ stats_json: { ...draft.stats_json, [s]: Math.trunc(e.target.valueAsNumber) } }) }} /></td><td>{v.class_bonus[s] ? `+${v.class_bonus[s]}` : ''}</td><td><input type="number" aria-label={`${s}, otros bonos`} value={draft.bonuses_json[s] ?? 0} onChange={(e) => { if (Number.isFinite(e.target.valueAsNumber)) set({ bonuses_json: { ...draft.bonuses_json, [s]: Math.trunc(e.target.valueAsNumber) } }) }} /></td><td><b>{v.total[s]}</b></td></tr>)}</tbody></table>
    <div className="cols four"><Num label="Nivel" min={0} max={max} value={draft.level} onChange={(n) => set({ level: Math.min(max, Math.max(0, n)) })} /><Field2 label="Experiencia" value={draft.xp} next={v.next_xp} onChange={(n) => set({ xp: n })} /></div>
    <fieldset className="field"><legend>Dinero</legend><div className="row tight">{COINS.map(([k, n]) => <label key={k} className="coin">{k}<input type="number" min={0} value={money[k] ?? 0} onChange={(e) => { const m = { ...money, [k]: Math.max(0, Math.trunc(e.target.valueAsNumber || 0)) }; set({ money: COINS.reduce((a, [c, x]) => a + (m[c] ?? 0) * x, 0) }); void n }} /></label>)}</div></fieldset>
    <section><div className="row between"><h2>Clases</h2><button onClick={() => setPick(true)}>Añadir clase o tier</button></div>
      {!v.owned.length && <p className="muted">Empieza por la pasiva de una clase base.</p>}
      {v.owned.map((t: Row) => <details key={t.link_id} className="tier"><summary><span>Nivel {t.level}</span><strong>{t.class_name}: {t.name}</strong><small>{t.tier ? `Tier ${t.tier}` : 'Pasiva'}{t.action && `, ${t.action.toLowerCase()}`}{t.cooldown ? `, recarga ${t.cooldown}` : ''}</small></summary><p className="pre">{t.body}</p><button className="quiet" onClick={() => void remove('sheet_tiers', t.link_id, `Quitar ${t.name}`)}>Quitar</button></details>)}</section>
    <Text label="Inventario" rows={5} value={draft.inventory} onChange={(x) => set({ inventory: x })} /><Text label="Notas de rol" rows={3} value={draft.notes} onChange={(x) => set({ notes: x })} />
    {pick && <Dialog title="Añadir clase o tier" onClose={() => setPick(false)} wide><p className="muted">Los requisitos se comparan con tus estadísticas base. Puedes añadir uno aunque no los cumplas; la hoja te avisará.</p><ul className="index">{v.available.map(({ tier: t, missing: m }: Row) => <li key={t.id}><button onClick={async () => { if (await save('sheet_tiers', { sheet_id: row.id, tier_id: t.id, level: t.tier === 0 && !v.owned.length ? 0 : draft.level }, `Añadir ${t.name}`, `${t.name} añadido.`)) setPick(false) }}><strong>{t.class_name}: {t.name}</strong><small>{t.tier ? `Tier ${t.tier}` : t.base ? 'Clase base' : 'Subclase'}</small><span>{t.body.split('\n').slice(t.tier ? 1 : 0).join(' ')}</span><small className={m.length ? 'warn' : 'good'}>{m.length ? `Falta ${m.join(' y ')}` : 'Cumples los requisitos'}</small></button></li>)}</ul></Dialog>}</>
}
const Field2 = ({ label, value, next, onChange }: { label: string; value: number; next: number | null; onChange: (n: number) => void }) => <div><Num label={label} min={0} value={value} onChange={onChange} />{next != null && <small className="muted">Siguiente nivel: {next.toLocaleString('es')}</small>}</div>
