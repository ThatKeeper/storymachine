import { useEffect, useMemo, useState } from 'react'
import { act, call, type Row, toast, useData } from '../api'
import { LEVELS } from '../codice'
import { counts, seal, stale } from '../equipo'
import { type Body, creature, gather, heroMoves, hideMove, type Move, type Strike } from '../laboratorio'
import { Load, Num, Page, Pick, STATS, Text, useEntities } from '../ui'
import { useBeasts } from './Codex'

type Unit = { key: number; side: 'A' | 'B'; kind: 'pj' | 'bestia' | 'mano'; ref: string; n: number; to: number; auto: boolean; hp?: number; off: string[]; attacks?: string[]; name: string; hand?: Row }
type Ready = { unit: Unit; name: string; note: string; fighter: Row; strikes: Strike[]; chosen: string[]; moves: Move[] }
// Lo elegido se conserva al cambiar de pantalla.
let kept: Unit[] = [], last: { size: number; r: Row }[] = [], next = 1, place = { hide: '10', night: false }
const num = (x: number, d = 1) => x.toLocaleString('es', { maximumFractionDigits: d })
const pct = (x: number, of: number) => `${Math.round((100 * x) / of)} %`
const SIDES = { A: 'Aliados', B: 'Enemigos' }

/** Una ficha del bando, ya lista para pelear. */
function useReady(units: Unit[], perPoint: number, beasts: ReturnType<typeof useBeasts>['data'], sheets: Record<string, Row>, races: Record<string, string>): (Ready | undefined)[] {
  return useMemo(() => units.map((u): Ready | undefined => {
    if (u.kind === 'bestia') {
      const [slug, k] = u.ref.split('/'), sp = beasts?.find((x) => x.slug === slug), f = sp?.forms[+k]
      if (!sp || !f) return undefined
      const c = creature(f, sp.name, perPoint)
      return { unit: u, name: sp.name, note: [f.stage, `dificultad ${LEVELS[f.level].toLowerCase()}`].filter(Boolean).join(', '), fighter: { ...c.fighter, hp_max: u.hp ?? c.fighter.hp_max }, strikes: c.ataques, chosen: u.attacks ?? c.ataques.map((a) => a.stat), moves: c.moves }
    }
    if (u.kind === 'mano') { const h = u.hand!; return { unit: u, name: h.name || 'Combatiente', note: 'escrito a mano', fighter: h, strikes: [{ name: h.stat, stat: h.stat, extra: '', kind: h.damage }], chosen: [h.stat], moves: [hideMove(true)] } }
    const v = sheets[u.ref]
    if (!v) return undefined
    const f = v.fighter as Row, val = (s: string) => (f.stats[s] ?? 1) + (f.bonus[s] ?? 0)
    const weapons: Strike[] = f.weapons.map((w: Row) => ({ name: w.name, stat: w.stat, extra: w.extra ?? '', kind: w.damage || 'Normal' }))
    const bare: Strike[] = STATS.filter((s) => s !== 'Constitución').map((s) => ({ name: s, stat: s, extra: '', kind: 'Normal' }))
    const strikes = [...weapons, ...bare.filter((b) => !weapons.some((w) => w.stat === b.stat))]
    // De entrada: sus armas y, si no lleva ninguna, su mejor estadística.
    const best = [...bare].sort((a, b) => val(b.stat) - val(a.stat))[0].name
    const body: Body = { stats: f.stats, bonus: f.bonus, count: {}, kind: weapons[0]?.kind }
    return { unit: u, name: f.name, note: `nivel ${v.sheet.level}`, fighter: { ...f, hp_max: u.hp ?? f.hp_max }, strikes, chosen: u.attacks ?? (weapons.length ? weapons.map((w) => w.name) : [best]), moves: heroMoves(v, body, (t, k) => counts(t, k as Parameters<typeof counts>[1]), races[v.sheet.character_id]) }
  }), [units, perPoint, beasts, sheets, races])
}

/** ¿Usa esta habilidad? `off` guarda las que se han cambiado respecto a cómo empiezan. */
const uses = (u: Unit, m: Move) => !m.why && u.off.includes(m.id) === !!m.idle
/** El combatiente tal como lo recibe el núcleo, repetido las veces que haga falta. */
function members(r: Ready, n: number, night: boolean): Row[] {
  const ataques = r.strikes.filter((s) => r.chosen.includes(r.unit.kind === 'pj' ? s.name : s.stat))
  return Array.from({ length: n }, (_, i) => ({ fighter: { ...r.fighter, id: '', side: r.unit.side, name: n > 1 ? `${r.name} ${i + 1}` : r.name }, ataques, ...gather(r.moves.filter((m) => uses(r.unit, m)), night), auto: r.unit.kind === 'bestia' && r.unit.auto, grupo: `${r.unit.key}|${r.name}` }))
}

export function Lab() {
  const rules = useData('rules.get').data?.definition_json
  const beasts = useBeasts().data
  const people = useEntities()
  const sheets = useData<Row[]>('list', { table: 'sheets' }).data
  const [units, setAll] = useState<Unit[]>(kept)
  const [runs, setRuns] = useState(500)
  const [busy, setBusy] = useState('')
  const [res, setRes] = useState(last)
  const [at, setAt] = useState(0)
  const ids = [...new Set(units.filter((u) => u.kind === 'pj').map((u) => u.ref))]
  const loaded = useData<Row[]>(ids.length ? 'lab.sheets' : null, { ids }).data
  const byId = useMemo(() => Object.fromEntries((loaded ?? []).map((v) => [v.sheet.id, v])), [loaded])
  // Una hoja guardada con una versión anterior suma primero lo que ahora se entiende de su equipo.
  const old = (loaded ?? []).map((v) => v.sheet as Row).find((x) => stale(x.gear_json))
  useEffect(() => { if (old) void act('save', { table: 'sheets', row: { id: old.id, gear_json: old.gear_json.map(seal) }, label: 'Recalcular equipo' }) }, [old?.id])
  const profiles = useData<Row[]>('list', { table: 'profiles' }).data
  const races = useMemo(() => Object.fromEntries((profiles ?? []).map((p) => [p.character_id, p.race ?? ''])), [profiles])
  const [scene, setScene] = useState(place), set = (x: Partial<typeof place>) => { place = { ...scene, ...x }; setScene(place) }
  const ready = useReady(units, rules?.personaje.vida_por_constitucion ?? 5, beasts, byId, races)
  if (!rules || !beasts || !sheets) return <div className="page"><Load /></div>

  const setUnits = (l: Unit[]) => { kept = l; setAll(l) }
  const put = (u: Unit) => setUnits(units.map((x) => x.key === u.key ? u : x))
  const add = (side: 'A' | 'B', kind: Unit['kind'], ref: string, name: string) => setUnits([...units, { key: next++, side, kind, ref, n: 1, to: 1, auto: true, off: [], name, ...(kind === 'mano' ? { hand: { name, stats: Object.fromEntries(STATS.map((s) => [s, 25])), bonus: {}, hp_max: 125, atk_extra: '', def_extra: '', stat: 'Fuerza', damage: 'Normal', anomalous: false } } : {}) }])
  const persons: [string, string][] = sheets.map((s) => [s.id, people.find((p) => p.id === s.character_id)?.name ?? '?'] as [string, string]).filter(([, n]) => n !== '?').sort((a, b) => a[1].localeCompare(b[1], 'es'))
  const all = ready.filter((r): r is Ready => !!r)
  const span = Math.max(0, ...all.map((r) => r.unit.to - r.unit.n)), size = (r: Ready, k: number) => Math.min(r.unit.n + k, r.unit.to)
  const count = (s: string, k: number) => all.filter((r) => r.unit.side === s).reduce((n, r) => n + size(r, k), 0)
  const label = (k: number) => `${count('A', k)} contra ${count('B', k)}`
  const missing = !count('A', 0) ? 'Añade a alguien en Aliados.' : !count('B', 0) ? 'Añade a alguien en Enemigos.' : all.length < units.length ? 'Cargando fichas…' : count('A', span) + count('B', span) > 16 ? 'Caben 16 combatientes como mucho.' : all.some((r) => !r.chosen.length) ? 'A alguien le falta un ataque.' : ''

  // Cuantos más pelean, más tarda cada combate: el tope mantiene la espera en segundos.
  const most = Math.min(5000, Math.floor(16000 / Math.max(2, count('A', span) + count('B', span)))), times = Math.min(runs, most)

  const run = async () => {
    const out: typeof last = []
    try {
      for (let k = 0; k <= span; k++) { setBusy(span ? `Simulando ${label(k)}…` : 'Simulando…'); out.push({ size: k, r: { ...(await call('lab.battle', { members: all.flatMap((r) => members(r, size(r, k), scene.night)), runs: times, escondite: +scene.hide })), label: label(k) } }) }
      last = out; setRes(out); setAt(0)
      requestAnimationFrame(() => document.querySelector('.lab')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
    } catch (e) { toast((e as Error).message, true) } finally { setBusy('') }
  }

  const team = (s: 'A' | 'B') => <section className={`lab-side side-${s}`} aria-label={SIDES[s]}>
    <h2>{SIDES[s]}</h2>
    <div className="lab-add">
      <Pick label="Añadir personaje" empty={persons.length ? 'Elige' : 'Aún no hay hojas'} value="" options={persons} onChange={(v) => v && add(s, 'pj', v, persons.find(([k]) => k === v)![1])} />
      <Pick label="Añadir criatura" empty="Elige" value="" options={beasts.flatMap((b) => b.forms.map((f, k): [string, string] => [`${b.slug}/${k}`, `${b.name}${f.stage ? ` (${f.stage})` : ''}, ${LEVELS[f.level].toLowerCase()}`]))} onChange={(v) => v && add(s, 'bestia', v, '')} />
      <button className="link" onClick={() => add(s, 'mano', '', 'Combatiente')}>Escribir a mano</button>
    </div>
    <ul className="lab-units">{units.map((u, i) => u.side === s && <li key={u.key}>{ready[i] ? <UnitCard r={ready[i]!} put={put} drop={() => setUnits(units.filter((x) => x.key !== u.key))} kinds={Object.keys(rules.tipos_de_dano)} /> : <Load />}</li>)}</ul>
  </section>

  const shown = res[Math.min(at, res.length - 1)]
  return <Page title="Laboratorio" intro="Enfrenta personajes y criaturas cientos de veces con las reglas actuales. No cambia nada de tu mundo.">
    <div className="lab-sides">{team('A')}{team('B')}</div>
    <div className="row end lab-go"><Num label="Combates" min={1} max={5000} value={runs} onChange={(v) => setRuns(Math.max(1, Math.min(5000, v)))} /><Pick label="Escondites" value={scene.hide} options={[['0', 'No hay'], ['5', 'Sencillos (5)'], ['10', 'Regulares (10)'], ['15', 'Difíciles (15)'], ['20', 'Legendarios (20)']]} onChange={(hide) => set({ hide: hide || '0' })} /><label className="check"><input type="checkbox" checked={scene.night} onChange={() => set({ night: !scene.night })} /><span>Es de noche</span></label><button className="primary" disabled={!!busy || !!missing} onClick={() => void run()}>{busy || (span ? `Simular ${span + 1} tamaños` : 'Simular')}</button><span className="muted" role="status">{missing || `${span ? `De ${label(0)} a ${label(span)}` : label(0)}${times < runs ? `. Con tantos, ${times.toLocaleString('es')} combates como mucho` : ''}`}</span></div>
    {shown && <section className="lab">
      {res.length > 1 && <table className="plain lab-sizes"><thead><tr><th>Combate</th><th>Ganan los aliados</th><th>Rondas</th></tr></thead><tbody>{res.map(({ r }, k) => <tr key={k} className={k === at ? 'now' : ''}><td><button className="link" aria-pressed={k === at} onClick={() => setAt(k)}>{r.label}</button></td><td><span className="meter-line"><i style={{ width: pct(r.wins[0], r.runs).replace(' ', '') }} /></span> {pct(r.wins[0], r.runs)}</td><td>{r.rounds.median}</td></tr>)}</tbody></table>}
      <Outcome key={shown.r.seed} r={shown.r} />
    </section>}
  </Page>
}

function UnitCard({ r, put, drop, kinds }: { r: Ready; put: (u: Unit) => void; drop: () => void; kinds: string[] }) {
  const { unit: u, fighter: f } = r
  const good = r.moves.filter((m) => !m.why), bad = r.moves.filter((m) => m.why)
  const key = (s: Strike) => u.kind === 'pj' ? s.name : s.stat
  const die = (s: string) => `${f.count?.[s] ?? 1}d${f.stats[s]}${f.bonus?.[s] ? `${f.bonus[s] > 0 ? '+' : ''}${f.bonus[s]}` : ''}`
  const hand = (x: Row) => put({ ...u, hand: { ...u.hand, ...x } })
  return <article className="unit">
    <header><h3>{r.name}</h3><small className="muted">{r.note}</small><button className="link" aria-label={`Quitar ${r.name}`} onClick={drop}>Quitar</button></header>
    {u.kind === 'bestia' && <><div className="modes" role="group" aria-label={`Cómo pelea ${r.name}`}>{([[true, 'Autocacería'], [false, 'Normal']] as const).map(([v, t]) => <button key={t} aria-pressed={u.auto === v} onClick={() => put({ ...u, auto: v })}>{t}</button>)}</div>
      <p className="muted small">{u.auto ? (r.strikes.length > 1 ? `Cada turno tira 1d2: con 1 ataca con ${r.strikes.find((s) => s.stat !== 'Arcano')?.stat ?? r.strikes[0].stat} y con 2, con Arcano. Usa sus habilidades en cuanto le sirven.` : `Solo tiene ataque de ${r.strikes[0]?.stat}. Usa sus habilidades en cuanto le sirven.`) : 'Elige cada turno la acción que más le conviene.'}</p></>}
    {u.kind === 'mano' ? <details open><summary>Datos</summary><Text label="Nombre" value={u.hand!.name} onChange={(name) => hand({ name })} /><div className="cols three">{STATS.map((s) => <Num key={s} label={s} min={1} value={f.stats[s]} onChange={(v) => hand({ stats: { ...f.stats, [s]: Math.max(1, v) }, ...(s === 'Constitución' ? { hp_max: Math.max(1, v) * 5 } : {}) })} />)}</div>
      <div className="cols three"><Num label="Vida" min={1} value={f.hp_max} onChange={(v) => hand({ hp_max: Math.max(1, v) })} /><Text label="Bono de ataque" value={f.atk_extra} placeholder="1d5+2" onChange={(v) => hand({ atk_extra: v })} /><Text label="Bono de defensa" value={f.def_extra} placeholder="+3" onChange={(v) => hand({ def_extra: v })} /></div>
      <div className="cols"><Pick label="Ataca con" value={u.hand!.stat} options={STATS.filter((s) => s !== 'Constitución').map((s) => [s, s])} onChange={(stat) => hand({ stat })} /><Pick label="Tipo de daño" value={u.hand!.damage} options={kinds.map((k) => [k, k])} onChange={(damage) => hand({ damage })} /></div></details>
      : <div className="field" role="group" aria-label={`Ataques de ${r.name}`}><span className="label">Ataca con</span><div className="chips">{r.strikes.map((s) => <button key={key(s)} aria-pressed={r.chosen.includes(key(s))} onClick={() => put({ ...u, attacks: r.chosen.includes(key(s)) ? r.chosen.filter((x) => x !== key(s)) : [...r.chosen, key(s)] })}>{s.name} <small>{die(s.stat)}{s.extra && `+${s.extra}`}</small></button>)}</div></div>}
    <div className="cols three lab-nums">{u.kind !== 'pj' && <><Num label="Cantidad" min={1} max={10} value={u.n} onChange={(v) => { const n = Math.max(1, Math.min(10, v)); put({ ...u, n, to: Math.max(n, u.to === u.n ? n : u.to) }) }} /><Num label="Hasta" min={u.n} max={10} value={u.to} onChange={(v) => put({ ...u, to: Math.max(u.n, Math.min(10, v)) })} /></>}
      {u.kind !== 'mano' && <Num label="Vida" min={1} value={f.hp_max} onChange={(v) => put({ ...u, hp: Math.max(1, v) })} />}</div>
    {!!r.moves.length && <details><summary>{good.filter((m) => uses(u, m)).length} de {r.moves.length} habilidades en juego</summary>
      <ul className="moves">{good.map((m) => <li key={m.id}><label className="check"><input type="checkbox" checked={uses(u, m)} onChange={() => put({ ...u, off: u.off.includes(m.id) ? u.off.filter((x) => x !== m.id) : [...u.off, m.id] })} /><span><b>{m.name}</b> <small className="muted">{m.slot === 'pasiva' ? 'siempre' : `acción ${m.slot}`}{u.kind === 'pj' && `, ${m.from}`}</small><br />{m.says}</span></label></li>)}
        {bad.map((m) => <li key={m.id} className="muted"><b>{m.name}</b>: {m.why!.replace(/^./, (c) => c.toLowerCase())}.</li>)}</ul></details>}
  </article>
}

function Outcome({ r }: { r: Row }) {
  const [a, b, none] = r.wins as number[]
  // Las copias de una misma criatura se resumen juntas.
  const groups = useMemo(() => { const g = new Map<string, Row[]>(); for (const m of r.members as Row[]) { const k = m.side + m.grupo; g.set(k, [...(g.get(k) ?? []), m]) } return [...g.values()] }, [r])
  const sum = (l: Row[], k: string) => l.reduce((n, m) => n + m[k], 0)
  const top = Math.max(1, ...groups.map((g) => sum(g, 'dealt'))), max = Math.max(...r.histogram.map((h: number[]) => h[1]))
  return <>
    <h2>{a === b ? 'Están igualados' : a > b ? `Ganan los aliados ${pct(a, r.runs)} de las veces` : `Ganan los enemigos ${pct(b, r.runs)} de las veces`}</h2>
    <div className="balance" role="img" aria-label={`Aliados ${pct(a, r.runs)}, enemigos ${pct(b, r.runs)}`}><i style={{ flex: a }} /><i style={{ flex: b }} /></div>
    <p>La mitad de los combates terminan en la ronda <b>{r.rounds.median}</b> o antes; ocho de cada diez, entre la {r.rounds.p10} y la {r.rounds.p90}.{!!none && ` ${none} no tuvieron ganador en 100 rondas.`}</p>
    <h3>Qué hace cada uno, de media por combate</h3>
    <div className="scroll"><table className="plain lab-who"><thead><tr><th>Combatiente</th><th>Sigue en pie</th><th>Daño que hace</th><th>Daño que recibe</th><th>Cura</th></tr></thead><tbody>{groups.map((g) => <tr key={g[0].side + g[0].grupo} className={`side-${g[0].side}`}><th scope="row">{g[0].grupo.split('|')[1]}{g.length > 1 && ` ×${g.length}`}</th>
      <td>{g.length > 1 ? `${num(sum(g, 'alive'))} de ${g.length}` : `${Math.round(100 * g[0].alive)} %`}</td><td><span className="meter-line"><i style={{ width: `${(100 * sum(g, 'dealt')) / top}%` }} /></span> {num(sum(g, 'dealt'), 0)}</td><td>{num(sum(g, 'taken'), 0)}</td><td>{num(sum(g, 'healed'), 0)}</td></tr>)}</tbody></table></div>
    <div className="lab-used">{groups.map((g) => { const used = new Map<string, number>(); for (const m of g) { for (const [k, v] of m.with) used.set(`Golpes de ${k}`, (used.get(`Golpes de ${k}`) ?? 0) + v); for (const [k, v] of m.used) used.set(k, (used.get(k) ?? 0) + v) } const d = g.reduce((x, m) => [x[0] + m.rolls[0], x[1] + m.rolls[1]], [0, 0]); return (used.size > 0 || d[0] + d[1] > 0) && <div key={g[0].side + g[0].grupo}><h4>{g[0].grupo.split('|')[1]}</h4><ul>{[...used].sort((x, y) => y[1] - x[1]).map(([k, v]) => <li key={k}><span>{k}</span> <b>{num(v)}</b></li>)}{d[0] + d[1] > 0 && <li><span>1d2 de autocacería</span> <b>{pct(d[0], d[0] + d[1])} / {pct(d[1], d[0] + d[1])}</b></li>}</ul></div> })}</div>
    <h3>Rondas que dura el combate</h3><div className="hist">{r.histogram.map(([k, v]: number[]) => <button key={k} type="button" className="bar" aria-label={`Desde la ronda ${k}: ${v} combates`}><em>{v} combates</em><div><i style={{ height: `${(100 * v) / max}%` }} /></div><span>{k}</span></button>)}</div>
    <details className="log lab-log"><summary>Ver un combate corriente paso a paso</summary><ol>{r.sample.log.map((l: string, i: number) => <li key={i} className={/^Ronda \d/.test(l) ? 'round' : ''}>{l}</li>)}</ol></details>
    <small className="muted">Semilla {r.seed}. Todos empiezan a 0 metros, como marcan las reglas. No se simulan las invocaciones, los objetos de un uso ni los hechizos, que aún no están en el códice.</small>
  </>
}
