// La ficha de un combatiente en el laboratorio: con qué tira, qué lleva puesto, cómo se comporta y qué sabe hacer.
import type { Row } from '../api'
import { type Gear, halves, join, KIND, type Kind, range, sources, wear, wornNotes } from '../equipo'
import type { Food, Move, Strike } from '../laboratorio'
import { Num, Pick, STATS, Text } from '../ui'

export type Unit = {
  key: number; side: 'A' | 'B'; kind: 'pj' | 'bestia' | 'mano'; ref: string; n: number; to: number; auto: boolean; hp?: number; off: string[]; attacks?: string[]; name: string; hand?: Row
  /** Cómo quiere quien juega que pelee, cuándo usa cada habilidad, qué piezas lleva en la prueba y qué ha comido. */
  trato?: Row; plan?: Record<string, string>; worn?: string[]; meals?: string[]
}
export type Ready = { unit: Unit; name: string; note: string; fighter: Row; strikes: Strike[]; chosen: string[]; moves: Move[]; v?: Row; clase?: string }

/** ¿Usa esta habilidad? `off` guarda las que se han cambiado respecto a cómo empiezan. */
export const uses = (u: Unit, m: Move) => !m.why && u.off.includes(m.id) === !!m.idle
export const strikeKey = (u: Unit, s: Strike) => u.kind === 'pj' ? s.name : s.stat
/** Lo que se tira al atacar: estadística, bonos, dados y lo que suma el arma y el resto del equipo. */
export const attackDie = (f: Row, s: Strike) => join([`${f.count?.[s.stat] ?? 1}d${f.stats[s.stat]}`, f.bonus?.[s.stat], f.dice?.[s.stat], s.extra, f.atk_extra])
/** `def_extra` ya trae los dados de Constitución de la hoja. */
export const defenseDie = (f: Row) => join([`${f.count?.['Constitución'] ?? 1}d${f.stats['Constitución']}`, f.bonus?.['Constitución'], f.def_extra])

const HOW: { id: string; label: string; options: [string, string][] }[] = [
  { id: 'estilo', label: 'Estilo', options: [['', 'Equilibrado'], ['agresivo', 'Agresivo: prima el daño'], ['prudente', 'Prudente: prima seguir en pie'], ['apoyo', 'De apoyo: prima a su grupo']] },
  { id: 'objetivo', label: 'A quién ataca', options: [['', 'A quien más le convenga'], ['debil', 'Al que menos vida tiene'], ['fuerte', 'Al más peligroso'], ['cerca', 'Al más cercano'], ['venganza', 'A quien le atacó'], ['azar', 'A cualquiera']] },
  { id: 'distancia', label: 'Distancia', options: [['', 'La de su arma'], ['cerca', 'Se pega al enemigo'], ['lejos', 'Guarda distancia'], ['quieto', 'No se mueve']] },
  { id: 'esquiva', label: 'Esquivar', options: [['', 'Cuando le conviene'], ['siempre', 'Siempre que pueda'], ['nunca', 'Nunca']] },
  { id: 'sacrificio', label: 'Ataque de sacrificio', options: [['', 'Cuando le conviene'], ['siempre', 'Siempre que pueda'], ['nunca', 'Nunca']] },
  { id: 'sigilo', label: 'Sigilo', options: [['', 'Antes de atacar'], ['final', 'Al acabar su turno'], ['nunca', 'No se esconde']] },
  { id: 'habilidades', label: 'Habilidades', options: [['', 'Cuando rinden'], ['pronto', 'En cuanto pueda'], ['reserva', 'Solo si rinden mucho']] },
  { id: 'cura_desde', label: 'Cura a los suyos', options: [['', 'Cuando rinde'], ['75', 'Por debajo del 75 %'], ['50', 'Por debajo del 50 %'], ['25', 'Por debajo del 25 %']] },
  { id: 'protege', label: 'Recibe golpes por otros', options: [['', 'Si salva a alguien'], ['siempre', 'Siempre que pueda'], ['nunca', 'Nunca']] },
  { id: 'marca', label: 'Marca del Ejecutor', options: [['', 'Carga 3 pegando a otro'], ['libre', 'Ataca a quien más le convenga']] },
  { id: 'pacto', label: 'Pacto Quebrado', options: [['', 'Nadie']] },
  { id: 'huye', label: 'Intenta huir', options: [['', 'Nunca'], ['50', 'Por debajo del 50 %'], ['25', 'Por debajo del 25 %'], ['10', 'Por debajo del 10 %']] },
]
// Una criatura no esquiva ni ataca en sacrificio por su cuenta.
const BEAST: Record<string, [string, string][]> = Object.fromEntries(['esquiva', 'sacrificio'].map((k) => [k, [['', 'Solo si una habilidad se lo permite'], ['convenga', 'Cuando le conviene'], ['siempre', 'Siempre que pueda'], ['nunca', 'Nunca']]]))
const WHEN: [string, string][] = [['', 'Cuando rinda'], ['oculto', 'Solo escondido'], ['fuera', 'Solo sin esconderse'], ['propio', 'Con menos de media vida'], ['apuro', 'Si alguien de su bando baja de media vida'], ['rematar', 'Contra quien baje de media vida'], ['sangra', 'Contra quien sangra']]

const Because = ({ rows }: { rows: { what: string; roll: string; why: string[] }[] }) => <ul className="lab-dice">{rows.map((r) => { const [lo, hi] = range(r.roll); return <li key={r.what}><span>{r.what}</span><b>{r.roll}</b><small>{lo === hi ? `Siempre ${lo}` : `De ${lo} a ${hi}`}. {r.why.join(', ')}</small></li> })}</ul>

/** Ranura a ranura: las piezas de su hoja, para probar otra combinación sin tocarla. */
function Slots({ r, put }: { r: Ready; put: (u: Unit) => void }) {
  const { unit: u, v } = r, gear = v!.sheet.gear_json as Gear[]
  if (!gear.length) return <p className="muted small">No tiene ninguna pieza en su hoja.</p>
  const toggle = (id: string) => put({ ...u, worn: wear(gear, id).filter((g) => g.on).map((g) => g.id) })
  const notes = wornNotes(gear)
  return <><dl className="lab-slots">{(Object.keys(KIND) as Kind[]).map((k) => { const l = gear.filter((g) => g.kind === k); return l.length > 0 && <div key={k}><dt>{KIND[k]}</dt><dd className="chips">{l.map((g) => <button key={g.id} aria-pressed={g.on} onClick={() => toggle(g.id)}>{g.name}</button>)}</dd></div> })}</dl>
    {notes.map((n) => <p key={n} className="muted small">{n}</p>)}
    {u.worn && <button className="link" onClick={() => put({ ...u, worn: undefined })}>Volver a lo que lleva en su hoja</button>}</>
}

export function UnitCard({ r, put, drop, kinds, rivals, foods, quick, base }: { r: Ready; put: (u: Unit) => void; drop: () => void; kinds: string[]; rivals: [string, string][]; foods: Food[]; quick: boolean; base: boolean }) {
  const { unit: u, fighter: f, v } = r
  const spare = (m: Move) => m.id.startsWith('esc-'), mine = r.moves.filter((m) => !spare(m)), good = mine.filter((m) => !m.why), bad = mine.filter((m) => m.why), extra = r.moves.filter(spare), used = r.moves.filter((m) => uses(u, m)).length
  const room = Math.floor((u.kind === 'bestia' ? 0 : (f.stats.Inteligencia ?? 0) + (f.bonus?.Inteligencia ?? 0)) / 10), tricks = r.moves.filter((m) => m.slot === 'reacción' && uses(u, m)).length
  const key = (s: Strike) => strikeKey(u, s)
  const hand = (x: Row) => put({ ...u, hand: { ...u.hand, ...x } })
  const trato = u.trato ?? {}, asked = Object.values(trato).filter(Boolean).length
  const on = v ? (v.sheet.gear_json as Gear[]).filter((g) => g.on) : []
  const why = (s: string) => v ? sources(v, v.sheet, s) : []
  const chosen = r.strikes.filter((s) => r.chosen.includes(key(s)))
  const rows = [...chosen.map((s) => { const g = on.find((x) => x.kind === 'arma' && x.name === s.name); return { what: s.name === s.stat ? `Ataque de ${s.stat}` : s.name, roll: attackDie(f, s), why: [`${s.stat} ${f.stats[s.stat]}`, ...why(s.stat), ...(g ? halves(g, f.stats).map(([x, d]) => `+${d} por la mitad de ${x}`) : []), ...(f.meal?.[s.stat] ?? []), `daño ${s.kind}`] } }),
    { what: 'Defensa', roll: defenseDie(f), why: [`Constitución ${f.stats['Constitución']}`, ...why('Constitución'), ...on.filter((g) => g.kind !== 'arma').flatMap((g) => halves(g, f.stats).map(([x, d]) => `+${d} por la mitad de ${x} (${g.name})`)), ...(f.meal?.['Constitución'] ?? []), ...(f.reduce ? [`además resta ${f.reduce} al daño`] : [])] }]
  const plan = (id: string, x: string) => { const { [id]: _, ...rest } = u.plan ?? {}; put({ ...u, plan: x ? { ...rest, [id]: x } : rest }) }
  const meal = (group: string) => foods.find((x) => x.group === group && u.meals?.includes(x.name))?.name ?? ''
  const eat = (group: string, name: string) => put({ ...u, meals: [...(u.meals ?? []).filter((n) => foods.find((x) => x.name === n)?.group !== group), ...(name ? [name] : [])] })
  const row = (m: Move) => <li key={m.id}><label className="check"><input type="checkbox" checked={uses(u, m)} onChange={() => put({ ...u, off: u.off.includes(m.id) ? u.off.filter((x) => x !== m.id) : [...u.off, m.id] })} /><span><b>{m.name}</b> <small className="muted">{m.id === 'sigilo' ? (quick ? 'acción menor' : 'acción regular') : m.slot === 'pasiva' ? 'siempre' : m.slot === 'reacción' ? 'reacción' : `acción ${m.slot}`}{u.kind === 'pj' && `, ${m.from}`}{m.when === 'noche' ? ', de noche' : m.when === 'dia' ? ', de día' : m.when === 'base' ? `, en su territorio${base ? '' : ' (ahora no lo está)'}` : ''}</small><br />{m.says}</span></label>
        {m.skill && uses(u, m) && !m.skill.inicio && <select aria-label={`Cuándo usa ${m.name}`} value={u.plan?.[m.id] ?? ''} onChange={(e) => plan(m.id, e.target.value)}>{WHEN.filter(([k]) => !k || k !== m.skill!.cuando).map(([k, t]) => <option key={k} value={k}>{k === '' && m.skill!.cuando ? WHEN.find(([x]) => x === m.skill!.cuando)?.[1] ?? t : t}</option>)}</select>}</li>
  return <article className="unit">
    <header><h3>{r.name}</h3><small className="muted">{r.note}</small><button className="link" aria-label={`Quitar ${r.name}`} onClick={drop}>Quitar</button></header>
    {u.kind === 'bestia' && <><div className="modes" role="group" aria-label={`Cómo pelea ${r.name}`}>{([[true, 'Autocacería'], [false, 'Normal']] as const).map(([x, t]) => <button key={t} aria-pressed={u.auto === x} onClick={() => put({ ...u, auto: x })}>{t}</button>)}</div>
      <p className="muted small">{u.auto ? (r.strikes.length > 1 ? `Cada turno tira 1d2: con 1 ataca con ${r.strikes.find((s) => s.stat !== 'Arcano')?.stat ?? r.strikes[0].stat} y con 2, con Arcano. Usa sus habilidades en cuanto le sirven.` : `Solo tiene ataque de ${r.strikes[0]?.stat}. Usa sus habilidades en cuanto le sirven.`) : 'Elige cada turno la acción que más le conviene.'}</p></>}
    {u.kind === 'mano' ? <details open><summary>Datos</summary><Text label="Nombre" value={u.hand!.name} onChange={(name) => hand({ name })} /><div className="cols three">{STATS.map((s) => <Num key={s} label={s} min={1} value={u.hand!.stats[s]} onChange={(x) => hand({ stats: { ...u.hand!.stats, [s]: Math.max(1, x) }, ...(s === 'Constitución' ? { hp_max: Math.max(1, x) * 5 } : {}) })} />)}</div>
      <div className="cols three"><Num label="Vida" min={1} value={u.hand!.hp_max} onChange={(x) => hand({ hp_max: Math.max(1, x) })} /><Text label="Bono de ataque" value={u.hand!.atk_extra} placeholder="1d5+2" onChange={(x) => hand({ atk_extra: x })} /><Text label="Bono de defensa" value={u.hand!.def_extra} placeholder="+3" onChange={(x) => hand({ def_extra: x })} /></div>
      <div className="cols"><Pick label="Ataca con" value={u.hand!.stat} options={STATS.filter((s) => s !== 'Constitución').map((s) => [s, s])} onChange={(stat) => hand({ stat })} /><Pick label="Tipo de daño" value={u.hand!.damage} options={kinds.map((k) => [k, k])} onChange={(damage) => hand({ damage })} /></div></details>
      : <div className="field" role="group" aria-label={`Ataques de ${r.name}`}><span className="label">Ataca con</span><div className="chips">{r.strikes.map((s) => <button key={key(s)} aria-pressed={r.chosen.includes(key(s))} onClick={() => put({ ...u, attacks: r.chosen.includes(key(s)) ? r.chosen.filter((x) => x !== key(s)) : [...r.chosen, key(s)] })}>{s.name} <small>{attackDie(f, s)}</small></button>)}</div></div>}
    <div className="cols three lab-nums">{u.kind !== 'pj' && <><Num label="Cantidad" min={1} max={10} value={u.n} onChange={(x) => { const n = Math.max(1, Math.min(10, x)); put({ ...u, n, to: Math.max(n, u.to === u.n ? n : u.to) }) }} /><Num label="Hasta" min={u.n} max={10} value={u.to} onChange={(x) => put({ ...u, to: Math.max(u.n, Math.min(10, x)) })} /></>}
      {u.kind !== 'mano' && <Num label="Vida" min={1} value={f.hp_max} onChange={(x) => put({ ...u, hp: Math.max(1, x) })} />}</div>
    <details><summary>Dado final{v && on.length > 0 && ` con ${on.length} ${on.length === 1 ? 'pieza' : 'piezas'}`}{u.worn && ', equipo de prueba'}</summary>
      {rows.length > 0 && <Because rows={rows} />}
      {v && <Slots r={r} put={put} />}
      {u.kind !== 'bestia' && foods.length > 0 && <div className="cols">{['Comidas', 'Bebidas'].map((g) => <Pick key={g} label={g === 'Comidas' ? 'Ha comido' : 'Ha bebido'} empty="Nada" value={meal(g)} options={foods.filter((x) => x.group === g).map((x) => [x.name, x.name])} onChange={(x) => eat(g, x)} />)}</div>}
      {foods.filter((x) => u.meals?.includes(x.name)).map((x) => <p key={x.name} className="muted small">{x.name}: {x.says}</p>)}</details>
    <details><summary>Cómo se comporta{asked > 0 && `, ${asked} ${asked === 1 ? 'cambio' : 'cambios'}`}</summary>
      <div className="cols lab-how">{HOW.filter((h) => { const need = h.id === 'marca' ? 'acecho' : h.id === 'pacto' ? 'pacto' : ''; return !need || r.moves.some((m) => m.traits?.[need] && uses(u, m)) }).map((h) => { const o = (u.kind === 'bestia' && BEAST[h.id]) || h.options; return <Pick key={h.id} label={h.label} value={String(trato[h.id] ?? '')} options={h.id === 'objetivo' ? [...o, ...rivals.map(([k, n]): [string, string] => [`=${k}`, `A ${n}`])] : h.id === 'pacto' ? [...o, ...rivals] : o} onChange={(x) => { const { [h.id]: _, ...rest } = trato; put({ ...u, trato: x ? { ...rest, [h.id]: x } : rest }) }} /> })}</div>
      {u.kind === 'bestia' && u.auto && <p className="muted small">En autocacería el tipo de ataque lo decide el 1d2. Lo demás se respeta.</p>}
      {asked > 0 && <button className="link" onClick={() => put({ ...u, trato: undefined })}>Dejar todo como al principio</button>}</details>
    {!!r.moves.length && <details><summary>{used} de {Math.max(used, mine.length)} habilidades en juego</summary>
      <ul className="moves">{good.map(row)}
        {bad.map((m) => <li key={m.id} className="muted"><b>{m.name}</b>: {m.why!.replace(/^./, (c) => c.toLowerCase())}.</li>)}</ul>
      {extra.length > 0 && <details className="spare"><summary>Probar otras escaramuzas</summary><p className="muted small">Con su Inteligencia caben {room}. En cada ronda solo sale una.{tricks > room && ` Ahora lleva ${tricks}.`}</p><ul className="moves">{extra.map(row)}</ul></details>}</details>}
  </article>
}
