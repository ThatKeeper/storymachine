import { useEffect, useRef, useState } from 'react'
import { act, remove, type Row, toast, useData } from '../api'
import { die } from '../ficha'
import { Confirm, Dialog, Empty, go, Load, Num, opts, Page, Pick, STATS, Text, useEntities } from '../ui'

const blank = (side = 'B'): Row => ({ name: '', side, stats: Object.fromEntries(STATS.map((s) => [s, 5])), hp: 25, hp_max: 25, pos: 0, atk_extra: '', def_extra: '', anomalous: false })
const types = (r: Row | undefined): [string, string][] => Object.keys(r?.definition_json.tipos_de_dano ?? { Normal: 0 }).map((k) => [k, k])

export function Combat({ id }: { id?: string }) {
  const { data, error } = useData<Row[]>('list', { table: 'encounters' })
  const [t, setT] = useState('')
  if (!data) return <div className="page"><Load error={error} /></div>
  const e = data.find((x) => x.id === id)
  if (e) return <Fight key={e.id} e={e} />
  const create = async () => { const r = await act('combat.create', { title: t }); if (r) go(`combate/${r.id}`) }
  return <Page title="Combate" intro="Encuentros con las distancias, acciones y tipos de daño de Arkenadia.">
    <form className="row end" onSubmit={(x) => { x.preventDefault(); void create() }}><Text label="Nombre del encuentro" value={t} placeholder="Emboscada en Humbra" onChange={setT} /><button className="primary">Preparar encuentro</button></form>
    {!data.length ? <Empty title="Sin encuentros">Ponle nombre al primero y añade combatientes.</Empty> : <ul className="index">{data.map((x) => <li key={x.id}><a href={`#/combate/${x.id}`}><strong>{x.title}</strong><small>{x.state_json.started ? `Ronda ${x.state_json.round}` : 'Sin empezar'}</small><span>{x.state_json.fighters.map((f: Row) => f.name).join(', ')}</span></a></li>)}</ul>}
  </Page>
}

function Fight({ e }: { e: Row }) {
  const s = e.state_json
  const rules = useData('rules.get').data
  const [add, setAdd] = useState(false)
  const [a, setA] = useState<Row>({ target: '', stat: 'Fuerza', damage: 'Normal', extra: '', mode: '', reaction: '', weak_stat: '', force: false, indoors: false, item: '', amount: 0 })
  const [sel, setSel] = useState<string>()
  const [n, setN] = useState(0)
  const log = useRef<HTMLOListElement>(null)
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight) }, [s.log.length])
  const cur = s.started ? s.fighters[s.turn] : undefined
  const alive = (f: Row) => !f.out && f.downed == null
  const foes = s.fighters.filter((f: Row) => f.id !== cur?.id && !f.out)
  const target = foes.some((f: Row) => f.id === a.target) ? a.target : foes.find((f: Row) => f.side !== cur?.side && alive(f))?.id ?? ''
  const lim = rules?.definition_json.combate.limite_metros ?? 5
  const run = (d: string, x: object = {}) => act('combat.do', { id: e.id, do: d, ...x })
  const go2 = (action: string, x: object = {}) => run('act', { args: { ...a, target, action, ...x } })
  const adj = (field: string, value = n) => sel && run('adjust', { args: { id: sel, field, value } })
  const cd = (k: string) => cur?.cds[k] > 0 ? ` (${cur.cds[k]})` : ''
  const sf = s.fighters.find((f: Row) => f.id === sel)
  const tf = s.fighters.find((f: Row) => f.id === target)
  const undo = async () => { const l = await act<string>('undo'); if (l) toast(`Deshecho: ${l}`) }
  return <Page title={e.title} intro={<span className="row"><a href="#/combate">Encuentros</a>{s.started && <span>Ronda {s.round}</span>}</span>} actions={<><button onClick={() => void undo()}>Deshacer</button><button onClick={() => setAdd(true)}>Añadir combatiente</button>{!s.started && <button className="primary" disabled={s.fighters.length < 2} onClick={() => void run('start')}>Tirar iniciativa y empezar</button>}<Confirm ask="Borrar encuentro" onYes={() => { void remove('encounters', e.id, `Borrar ${e.title}`); go('combate') }}>Borrar</Confirm></>}>
    <div className="field-line" style={{ '--n': lim * 2 + 1 } as React.CSSProperties} aria-label="Distancias">{Array.from({ length: lim * 2 + 1 }, (_, i) => i - lim).map((p) => <div key={p} className={cur?.pos === p ? 'spot here' : 'spot'}><div className="tokens">{s.fighters.filter((f: Row) => f.pos === p && !f.out).map((f: Row) => <button key={f.id} className={`token side-${f.side} ${f.downed != null ? 'down' : ''} ${cur?.id === f.id ? 'turn' : ''}`} aria-pressed={sel === f.id} onClick={() => setSel(sel === f.id ? undefined : f.id)}><b>{f.name}</b><i style={{ width: `${(100 * f.hp) / f.hp_max}%` }} /><small>{f.hp}/{f.hp_max}{f.armor ? ` +${f.armor}` : ''}</small></button>)}</div><span className="metre">{p > 0 ? `+${p}` : p}</span></div>)}</div>
    <div className="fight">
      <section className="order"><h2>{s.started ? 'Orden de turnos' : 'Combatientes'}</h2><ol>{s.fighters.map((f: Row) => <li key={f.id} className={`${cur?.id === f.id ? 'turn' : ''} ${alive(f) ? '' : 'gone'}`}><button onClick={() => setSel(f.id)}><span className="num">{s.started ? f.initiative : ''}</span><strong>{f.name}</strong><span>{f.out ? 'Fuera' : f.downed != null ? `Caído, ${f.downed} turnos` : `${f.hp}/${f.hp_max}`}</span><small>{[...f.effects.map((x: Row) => `${x.nombre} ${x.turnos}`), f.lose_turn && 'Pierde el próximo turno', f.absolute && 'Defensa absoluta'].filter(Boolean).join(', ')}</small></button></li>)}</ol>
        {!s.fighters.length && <p className="muted">Añade al menos dos combatientes.</p>}
        {sf && <div className="panel"><h3>Corregir a {sf.name}</h3><Num label="Cantidad" value={n} onChange={setN} /><div className="row"><button onClick={() => void adj('damage')}>Daño</button><button onClick={() => void adj('heal')}>Curar</button><button onClick={() => void adj('armor')}>Sobrearmadura</button><button onClick={() => void adj('pos')}>Colocar en metro</button><button onClick={() => void adj('clear')}>Quitar estados</button><Confirm ask="Sacar del encuentro" onYes={() => { void adj('remove'); setSel(undefined) }}>Sacar</Confirm></div></div>}</section>
      <section className="actions">{!cur ? <Empty title="El combate no ha empezado">Todos empiezan en el metro 0. Puedes recolocarlos seleccionándolos.</Empty> : <><h2>Turno de {cur.name}</h2>
        <div className="cols"><Pick label="Objetivo" value={target} options={opts(foes)} onChange={(v) => setA({ ...a, target: v })} />{!!cur.weapons?.length && <Pick label="Arma" empty="Sin arma" value={a.weapon && cur.weapons.some((w: Row) => w.name === a.weapon) ? a.weapon : ''} options={cur.weapons.map((w: Row) => [w.name, w.name])} onChange={(v) => { const w = cur.weapons.find((x: Row) => x.name === v); setA({ ...a, weapon: v, ...(w ? { stat: w.stat, damage: w.damage ?? 'Normal', extra: w.extra } : { extra: '' }) }) }} />}<Pick label="Atacar con" value={a.stat} options={STATS.map((x) => [x, `${x} (${die(cur.stats[x], cur.bonus?.[x], cur.dice?.[x])})`])} onChange={(v) => setA({ ...a, stat: v })} /><Pick label="Tipo de daño" value={a.damage} options={types(rules)} onChange={(v) => setA({ ...a, damage: v })} /><Text label="Dado extra del arma o hechizo" value={a.extra} placeholder="1d5+2" onChange={(v) => setA({ ...a, extra: v })} />
          <Pick label={`Respuesta de ${tf?.name ?? 'quien defiende'}`} value={a.reaction} options={[['', 'Defender'], ['esquivar', 'Esquivar'], ['ninguna', 'No defenderse']]} onChange={(v) => setA({ ...a, reaction: v })} /><Pick label="Situación" value={a.mode} options={[['', 'Normal'], ['sigilo', 'Desde sigilo']]} onChange={(v) => setA({ ...a, mode: v })} />{a.damage === 'Debilitante' && <Pick label="Estadística que debilita" empty="Elige" value={a.weak_stat} options={STATS.map((x) => [x, x])} onChange={(v) => setA({ ...a, weak_stat: v })} />}</div>
        <div className="act-group"><h3>Acción regular {cur.used_regular && <small>usada</small>}</h3><div className="row"><button className="primary" onClick={() => void go2('atacar')}>Atacar</button><button onClick={() => void go2('sacrificio')}>Ataque de sacrificio{cd('sacrificio')}</button><button onClick={() => void go2('defensa_absoluta')}>Defensa absoluta{cd('defensa_absoluta')}</button><button onClick={() => void go2('acercar')}>Acercar 1d2{cd('acercar')}</button><button onClick={() => void go2('alejar')}>Alejar 1d2{cd('alejar')}</button><button onClick={() => void go2('escapar')}>Escapar{cd('escapar')}</button></div></div>
        <div className="act-group"><h3>Acción menor {cur.used_minor && <small>usada</small>}</h3><div className="row end"><button onClick={() => void go2('caminar', { dir: 'acercar' })}>Caminar hacia el enemigo</button><button onClick={() => void go2('caminar', { dir: 'alejar' })}>Caminar hacia atrás</button><Text label="Objeto" value={a.item} placeholder="Poción" onChange={(v) => setA({ ...a, item: v })} /><Num label="Cura" min={0} value={a.amount} onChange={(v) => setA({ ...a, amount: v })} /><button onClick={() => void go2('consumir')}>Consumir{cd('consumir')}</button></div></div>
        <div className="row between"><span className="row"><label className="check"><input type="checkbox" checked={a.force} onChange={(x) => setA({ ...a, force: x.target.checked })} />Saltar límites del sistema</label><label className="check"><input type="checkbox" checked={a.indoors} onChange={(x) => setA({ ...a, indoors: x.target.checked })} />En interiores</label></span><button className="primary" onClick={() => void run('act', { args: { action: 'terminar' } })}>Terminar turno</button></div></>}</section>
      <section className="log"><h2>Registro</h2><ol ref={log} tabIndex={0}>{s.log.map((l: string, i: number) => <li key={i} className={/^Ronda/.test(l) ? 'round' : ''}>{l}</li>)}</ol></section></div>
    {add && <AddFighter onClose={() => setAdd(false)} run={run} />}
  </Page>
}
function AddFighter({ onClose, run }: { onClose: () => void; run: (d: string, x: object) => Promise<Row | undefined> }) {
  const sheets = useData<Row[]>('list', { table: 'sheets' }).data ?? []
  const people = useEntities()
  const [f, setF] = useState(blank())
  const [sh, setSh] = useState({ id: '', side: 'A' })
  const sides: [string, string][] = [['A', 'Aliados'], ['B', 'Enemigos']]
  return <Dialog title="Añadir combatiente" onClose={onClose} wide>
    <section><h3>Desde una hoja de personaje</h3>{sheets.length ? <div className="row end"><Pick label="Personaje" empty="Elige" value={sh.id} options={sheets.map((s) => [s.id, people.find((p) => p.id === s.character_id)?.name ?? '?'])} onChange={(v) => setSh({ ...sh, id: v })} /><Pick label="Bando" value={sh.side} options={sides} onChange={(v) => setSh({ ...sh, side: v })} /><button disabled={!sh.id} onClick={async () => { if (await run('add_sheet', { sheet_id: sh.id, side: sh.side })) onClose() }}>Añadir</button></div> : <p className="muted">Ningún personaje tiene hoja de rol todavía.</p>}</section>
    <section><h3>Escribirlo a mano</h3><div className="cols"><Text label="Nombre" value={f.name} onChange={(v) => setF({ ...f, name: v })} /><Pick label="Bando" value={f.side} options={sides} onChange={(v) => setF({ ...f, side: v })} /></div><FighterForm f={f} set={setF} />
      <label className="check"><input type="checkbox" checked={f.anomalous} onChange={(x) => setF({ ...f, anomalous: x.target.checked })} />Criatura del bestiario o con maldición</label><button className="primary" onClick={async () => { if (await run('add', { fighter: { ...f, hp: f.hp_max } })) onClose() }}>Añadir al encuentro</button></section></Dialog>
}
function FighterForm({ f, set }: { f: Row; set: (f: Row) => void }) {
  const hp = useData('rules.get').data?.definition_json.personaje.vida_por_constitucion ?? 5
  return <><div className="cols three">{STATS.map((s) => <Num key={s} label={s} min={1} value={f.stats[s]} onChange={(v) => set({ ...f, stats: { ...f.stats, [s]: v }, ...(s === 'Constitución' ? { hp_max: v * hp, hp: v * hp } : {}) })} />)}</div>
    <div className="cols three"><Num label="Vida" min={1} value={f.hp_max} onChange={(v) => set({ ...f, hp_max: v, hp: v })} /><Text label="Bono de ataque" value={f.atk_extra} placeholder="1d5+2" onChange={(v) => set({ ...f, atk_extra: v })} /><Text label="Bono de defensa" value={f.def_extra} placeholder="+3" onChange={(v) => set({ ...f, def_extra: v })} /></div></>
}

export function Dice() {
  const sheets = useData<Row[]>('list', { table: 'sheets' }).data ?? []
  const people = useEntities()
  const rolls = useData<Row[]>('list', { table: 'rolls', order: 'created_at' }).data ?? []
  const rules = useData('rules.get').data?.definition_json
  const [who, setWho] = useState('')
  const [x, setX] = useState('1d20')
  const [c, setC] = useState({ skill: 'Percepción', dc: 10, mode: 0 })
  const [last, setLast] = useState<Row>()
  if (!rules) return <div className="page"><Load /></div>
  const skills: [string, string][] = Object.entries(rules.desafio.habilidades as Record<string, string[]>).flatMap(([s, l]) => l.map((k): [string, string] => [k, `${k} (${s})`]))
  const stat = Object.entries(rules.desafio.habilidades as Record<string, string[]>).find(([, l]) => l.includes(c.skill))?.[0] ?? 'Fuerza'
  const name = people.find((p) => p.id === sheets.find((s) => s.id === who)?.character_id)?.name
  const roll = async () => { const r = await act('roll', { expression: x, sheet_id: who, stats: {}, label: name ?? '' }); if (r) setLast(r) }
  const chal = async () => { const r = await act('challenge', { stat, dc: c.dc, mode: c.mode, sheet_id: who, stats: {}, label: [name, c.skill].filter(Boolean).join(', ') }); if (r) setLast(r) }
  const show = (r: Row) => { const j = r.result_json; return j.parts ? j.parts.map((p: Row) => (p.value < 0 ? '-' : '') + (p.dice.length ? `${p.text}: ${p.dice.join(', ')}` : /^\d+$/.test(p.text) ? p.text : `${p.text} (${Math.abs(p.value)})`)).join(' + ').replace(/\+ -/g, '- ') : `Dado ${j.dice.join(' y ')}${j.modifier ? `, +${j.modifier}` : ''} contra ${j.dc}` }
  const verdict = (r: Row) => r.result_json.critical ? 'Éxito crítico' : r.result_json.fumble ? 'Fallo crítico' : r.result_json.success == null ? '' : r.result_json.success ? 'Éxito' : 'Fallo'
  return <Page title="Dados y desafíos" actions={<Pick label="Tirar como" empty="Sin personaje" value={who} options={sheets.map((s) => [s.id, people.find((p) => p.id === s.character_id)?.name ?? '?'])} onChange={setWho} />}>
    <div className="cols dice"><section><h2>Tirada libre</h2><form className="row end" onSubmit={(e) => { e.preventDefault(); void roll() }}><Text label="Dados" value={x} onChange={setX} hint={who ? 'También vale 1dFuerza, que ya suma sus bonos, pasivas y equipo, o 1d20+Destreza.' : 'Elige un personaje para usar 1dFuerza.'} /><button className="primary">Tirar</button></form><div className="dice-set" role="group" aria-label="Dados habituales">{['1d4', '1d5', '1d6', '1d10', '1d20', '1d100'].map((d) => <button key={d} className="die" aria-label={`Preparar ${d}`} aria-pressed={x === d} onClick={() => setX(d)}><b>{d.slice(2)}</b></button>)}</div>
      <h2>Desafío</h2><Pick label="Habilidad" value={c.skill} options={skills} onChange={(v) => setC({ ...c, skill: v })} /><div className="cols"><Pick label="Dificultad" value={String(c.dc)} options={Object.entries(rules.desafio.dificultades).map(([k, v]) => [String(v), `${k} (${v})`])} onChange={(v) => setC({ ...c, dc: +v })} /><Pick label="Condición" value={String(c.mode)} options={[['0', 'Normal'], ['1', 'Ventaja'], ['-1', 'Desventaja']]} onChange={(v) => setC({ ...c, mode: +v })} /></div><button className="primary" onClick={() => void chal()}>Superar desafío</button></section>
      <section aria-live="polite" className="result">{last ? <><div className="die big" key={last.id ?? rolls.length}><output>{last.total}</output></div><strong>{verdict(last)}</strong><p>{show(last)}</p></> : <p className="muted">El resultado aparecerá aquí.</p>}</section></div>
    <h2>Historial</h2>{!rolls.length ? <p className="muted">Todavía no has tirado.</p> : <table className="plain"><tbody>{rolls.slice(-40).reverse().map((r) => <tr key={r.id}><td><b>{r.total}</b></td><td>{r.expression}</td><td>{r.label}</td><td>{show(r)}</td><td>{verdict(r)}</td></tr>)}</tbody></table>}
  </Page>
}

export function Lab() {
  const rules = useData('rules.get').data
  const mk = (n: string) => ({ fighter: { ...blank(), name: n, stats: Object.fromEntries(STATS.map((s) => [s, 25])), hp: 125, hp_max: 125 }, stat: 'Fuerza', damage: 'Normal' })
  const [a, setA] = useState<Row>(mk('Combatiente A')), [b, setB] = useState<Row>(mk('Combatiente B'))
  const [runs, setRuns] = useState(2000)
  const [busy, setBusy] = useState(false)
  const [r, setR] = useState<Row>()
  const go2 = async () => { setBusy(true); const x = await act('lab.duel', { a, b, runs }); setBusy(false); if (x) setR(x) }
  const num = (x: number) => x.toLocaleString('es', { maximumFractionDigits: 1 })
  const max = r ? Math.max(...r.histogram.map((h: number[]) => h[1])) : 1
  const side = (v: Row, set: (r: Row) => void) => <section className="panel"><Text label="Nombre" value={v.fighter.name} onChange={(x) => set({ ...v, fighter: { ...v.fighter, name: x } })} /><FighterForm f={v.fighter} set={(f) => set({ ...v, fighter: f })} /><div className="cols"><Pick label="Ataca con" value={v.stat} options={STATS.filter((s) => s !== 'Constitución').map((s) => [s, s])} onChange={(x) => set({ ...v, stat: x })} /><Pick label="Tipo de daño" value={v.damage} options={types(rules)} onChange={(x) => set({ ...v, damage: x })} /></div></section>
  return <Page title="Laboratorio" intro="Repite un duelo miles de veces con las reglas actuales. No cambia nada de tu mundo.">
    <div className="cols">{side(a, setA)}{side(b, setB)}</div>
    <div className="row end"><Num label="Combates" min={1} max={20000} value={runs} onChange={setRuns} /><button className="primary" disabled={busy} onClick={() => void go2()}>{busy ? 'Simulando…' : 'Simular'}</button></div>
    {r && <section className="lab"><h2>{a.fighter.name} gana {Math.round((100 * r.wins_a) / r.runs)} % y {b.fighter.name} {Math.round((100 * r.wins_b) / r.runs)} %</h2><div className="balance" role="img" aria-label="Reparto de victorias"><i style={{ flex: r.wins_a }} /><i style={{ flex: r.wins_b }} /></div>
      <p>La mitad de los combates terminan antes de la ronda <b>{r.rounds.median}</b>; ocho de cada diez, entre la {r.rounds.p10} y la {r.rounds.p90}. Cada ataque hace {num(r.damage_per_attack)} de daño de media y hacen falta {num(r.attacks_per_fight)} ataques por combate.</p>
      <h3>Rondas que dura el combate</h3><div className="hist">{r.histogram.map(([k, v]: number[]) => <button key={k} type="button" className="bar" aria-label={`Desde la ronda ${k}: ${v} combates`}><em>{v} combates</em><div><i style={{ height: `${(100 * v) / max}%` }} /></div><span>{k}</span></button>)}</div><small className="muted">Semilla {r.seed}. Los combatientes solo atacan y defienden: sin movimiento, esquives ni habilidades de clase.{r.unfinished ? ` ${r.unfinished} combates no terminaron en 300 rondas.` : ''}</small></section>}
  </Page>
}
