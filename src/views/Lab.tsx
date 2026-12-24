// Laboratorio de combate: dos bandos, la escena y cientos de combates con las reglas actuales.
import { useEffect, useMemo, useRef, useState } from 'react'
import { act, call, type Row, toast, useData } from '../api'
import { LEVELS } from '../codice'
import { counts, type Gear, join, KIND, seal, stale } from '../equipo'
import { type Body, creature, type Food, foods as readFoods, gather, heroMoves, hideMove, type Strike, trickMoves } from '../laboratorio'
import { Load, Num, Page, Pick, STATS, useEntities } from '../ui'
import { useBeasts, useCatalog } from './Codex'
import { type Ready, strikeKey, type Unit, UnitCard, uses } from './LabCard'
import { Outcome, pct, type Probe, run as fight } from './LabResult'

type Place = { hide: string; night: boolean; far: string; land: '' | 'A' | 'B'; quick: boolean }
type Shown = { size: number; r: Row; was?: Row }
type World = { perPoint: number; beasts: ReturnType<typeof useBeasts>['data']; sheets: Record<string, Row>; races: Record<string, string>; foods: Food[]; tricks: { name: string; text: string }[] }
// Lo elegido se conserva al cambiar de pantalla y al volver a abrir la página en este navegador.
const KEY = 'sm-laboratorio', saved = (() => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return Array.isArray(x?.units) ? x as { units: Unit[]; place: Place } : undefined } catch { return undefined } })()
let kept: Unit[] = saved?.units ?? [], last: Shown[] = [], next = Math.max(0, ...kept.map((u) => u.key)) + 1
let place: Place = { hide: '10', night: false, far: '0', land: '', quick: false, ...saved?.place }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ units: kept, place })) } catch { /* sin sitio: solo dura lo que la pestaña */ } }
const SIDES = { A: 'Aliados', B: 'Enemigos' }

/** Una ficha del bando, ya lista para pelear. */
function prepare(u: Unit, w: World): Ready | undefined {
  // Lo que ha comido suma aparte: el dado base no cambia.
  const eaten = w.foods.filter((x) => u.meals?.includes(x.name))
  const fed = (f: Row): Row => {
    if (!eaten.length) return f
    const bonus = { ...f.bonus }, dice = { ...f.dice }, meal: Record<string, string[]> = {}
    for (const x of eaten) { for (const [s, n] of Object.entries(x.bonus)) { bonus[s] = (bonus[s] ?? 0) + n; (meal[s] ??= []).push(`${n > 0 ? '+' : '−'}${Math.abs(n)} ${x.name}`) } for (const [s, d] of Object.entries(x.dice)) { dice[s] = join([dice[s], d]); (meal[s] ??= []).push(`+${d} ${x.name}`) } }
    return { ...f, bonus, dice, meal, def_extra: join([f.def_extra, eaten.map((x) => x.dice['Constitución']).filter(Boolean).join('+')]), hp_max: f.hp_max + eaten.reduce((n, x) => n + x.life, 0) }
  }
  const table = eaten.filter((x) => Object.keys(x.traits).length).map((x) => ({ id: `mesa-${x.name}`, name: x.name, from: x.group === 'Bebidas' ? 'Bebida' : 'Comida', text: '', slot: 'pasiva', traits: x.traits, says: x.says }))
  if (u.kind === 'bestia') {
    const [slug, k] = u.ref.split('/'), sp = w.beasts?.find((x) => x.slug === slug), f = sp?.forms[+k]
    if (!sp || !f) return undefined
    const c = creature(f, sp.name, w.perPoint)
    return { unit: u, name: sp.name, note: [f.stage, `dificultad ${LEVELS[f.level].toLowerCase()}`].filter(Boolean).join(', '), fighter: { ...c.fighter, hp_max: u.hp ?? c.fighter.hp_max }, strikes: c.ataques, chosen: u.attacks ?? c.ataques.map((a) => a.stat), moves: c.moves }
  }
  if (u.kind === 'mano') { const h = u.hand!; return { unit: u, name: h.name || 'Combatiente', note: 'escrito a mano', fighter: fed(h), strikes: [{ name: h.stat, stat: h.stat, extra: '', kind: h.damage }], chosen: [h.stat], moves: [hideMove(true), ...table, ...trickMoves(w.tricks, [])] } }
  const v = w.sheets[u.key]
  if (!v) return undefined
  const f = v.fighter as Row, val = (s: string) => (f.stats[s] ?? 1) + (f.bonus[s] ?? 0), race = w.races[v.sheet.character_id] ?? '', clase = (v.owned as Row[]).find((x) => x.tier === 0)?.class_name ?? ''
  // Las garras de su genética hacen que sus golpes sin arma corten.
  const claws = (v.sheet.genes_json as Row[] ?? []).some((g) => /garras retr[aá]ctiles/i.test(g.name))
  const weapons: Strike[] = f.weapons.map((x: Row) => ({ name: x.name, stat: x.stat, extra: x.extra ?? '', kind: x.damage || 'Normal' }))
  const bare: Strike[] = STATS.filter((s) => s !== 'Constitución').map((s) => ({ name: s, stat: s, extra: '', kind: claws ? 'Cortante' : 'Normal' }))
  const strikes = [...weapons, ...bare.filter((b) => !weapons.some((x) => x.stat === b.stat))]
  // De entrada: sus armas y, si no lleva ninguna, su mejor estadística.
  const best = [...bare].sort((a, b) => val(b.stat) - val(a.stat))[0].name, asked = u.attacks?.filter((n) => strikes.some((s) => s.name === n))
  const body: Body = { stats: f.stats, bonus: f.bonus, count: {}, kind: weapons[0]?.kind }
  const own = heroMoves(v, body, (t, k) => counts(t, k as Parameters<typeof counts>[1]), race), full = fed(f)
  return { unit: u, v, clase, name: f.name, note: [race, `nivel ${v.sheet.level}`, clase].filter(Boolean).join(', '), fighter: { ...full, hp_max: u.hp ?? full.hp_max }, strikes, chosen: u.attacks && (asked!.length || !u.attacks.length) ? asked! : weapons.length ? weapons.map((x) => x.name) : [best], moves: [...own, ...table, ...trickMoves(w.tricks, own)] }
}
/** El combatiente tal como lo recibe el núcleo, repetido las veces que haga falta. */
function members(r: Ready, n: number, at: Place): Row[] {
  const u = r.unit, ataques = r.strikes.filter((s) => r.chosen.includes(strikeKey(u, s))), { meal: _, ...f } = r.fighter
  const got = gather(r.moves.filter((m) => uses(u, m)), { night: at.night, base: at.land === u.side ? 'si' : '' }, u.plan), hide = (got.rasgos as Row).sigilo
  const t = u.trato ?? {}, trato = { ...t, cura_desde: +(t.cura_desde ?? 0), huye: +(t.huye ?? 0) }
  return Array.from({ length: n }, (_, i) => ({ fighter: { ...f, id: '', side: u.side, name: n > 1 ? `${r.name} ${i + 1}` : r.name, pos: u.side === 'B' ? +at.far : 0 }, ataques, ...got, ...(at.quick && hide?.entra && { rasgos: { ...got.rasgos, sigilo: { ...hide, menor: true } } }),
    auto: u.kind === 'bestia' && u.auto, bestia: u.kind === 'bestia', clase: r.clase ?? '', trato, grupo: `${u.key}|${r.name}` }))
}

const callSheets = (ids: Row[]) => call<Row[]>('lab.sheets', { ids })

export function Lab() {
  const rules = useData('rules.get').data?.definition_json
  const beasts = useBeasts().data, catalog = useCatalog().data
  const people = useEntities()
  const sheets = useData<Row[]>('list', { table: 'sheets' }).data
  const [units, setAll] = useState<Unit[]>(kept)
  const [runs, setRuns] = useState(500)
  const [busy, setBusy] = useState('')
  const [res, setRes] = useState(last)
  const [at, setAt] = useState(0)
  // Una hoja por combatiente: dos copias del mismo personaje pueden probar equipos distintos.
  const ids = units.filter((u) => u.kind === 'pj' && sheets?.some((s) => s.id === u.ref)).map((u) => ({ id: u.ref, key: u.key, ...(u.worn && { puesto: u.worn }) }))
  const loaded = useData<Row[]>(ids.length ? 'lab.sheets' : null, { ids }).data, held = useRef<Record<string, Row>>({})
  const byKey = useMemo(() => { if (loaded) held.current = { ...held.current, ...Object.fromEntries(loaded.map((v) => [v.key, v])) }; return held.current }, [loaded])
  // Una hoja guardada con una versión anterior suma primero lo que ahora se entiende de su equipo.
  const old = (loaded ?? []).map((v) => v.sheet as Row).find((x) => stale(x.gear_json))
  useEffect(() => { if (old) void act('save', { table: 'sheets', row: { id: old.id, gear_json: sheets!.find((s) => s.id === old.id)!.gear_json.map(seal) }, label: 'Recalcular equipo' }) }, [old?.id])
  const profiles = useData<Row[]>('list', { table: 'profiles' }).data
  const races = useMemo(() => Object.fromEntries((profiles ?? []).map((p) => [p.character_id, p.race ?? ''])), [profiles])
  const [scene, setScene] = useState(place), set = (x: Partial<Place>) => { place = { ...scene, ...x }; setScene(place); keep() }
  const world = useMemo((): World => ({ perPoint: rules?.personaje.vida_por_constitucion ?? 5, beasts, sheets: byKey, races, foods: readFoods(catalog?.things ?? []), tricks: (catalog?.things ?? []).filter((x) => x.kind === 'escaramuza').map((x) => ({ name: x.name, text: x.about })) }), [rules, beasts, byKey, races, catalog])
  const ready = useMemo(() => units.map((u) => prepare(u, world)), [units, world])
  // Si han borrado una hoja mientras tanto, su combatiente se va con ella.
  useEffect(() => { if (sheets && beasts) { const l = units.filter((u) => u.kind === 'mano' || (u.kind === 'pj' ? sheets.some((s) => s.id === u.ref) : beasts.some((b) => b.slug === u.ref.split('/')[0]))); if (l.length < units.length) setUnits(l) } }, [sheets, beasts])
  if (!rules || !beasts || !sheets) return <div className="page"><Load /></div>

  function setUnits(l: Unit[]) { kept = l; setAll(l); keep() }
  const put = (u: Unit) => setUnits(units.map((x) => x.key === u.key ? u : x))
  const add = (side: 'A' | 'B', kind: Unit['kind'], ref: string, name: string) => setUnits([...units, { key: next++, side, kind, ref, n: 1, to: 1, auto: true, off: [], name, ...(kind === 'mano' ? { hand: { name, stats: Object.fromEntries(STATS.map((s) => [s, 25])), bonus: {}, dice: {}, hp_max: 125, atk_extra: '', def_extra: '', stat: 'Fuerza', damage: 'Normal', anomalous: false } } : {}) }])
  const persons: [string, string][] = sheets.map((s) => [s.id, people.find((p) => p.id === s.character_id)?.name ?? '?'] as [string, string]).filter(([, n]) => n !== '?').sort((a, b) => a[1].localeCompare(b[1], 'es'))
  const all = ready.filter((r): r is Ready => !!r)
  const span = Math.max(0, ...all.map((r) => r.unit.to - r.unit.n)), size = (r: Ready, k: number) => Math.min(r.unit.n + k, r.unit.to)
  const count = (s: string, k: number) => all.filter((r) => r.unit.side === s).reduce((n, r) => n + size(r, k), 0)
  const label = (k: number) => `${count('A', k)} contra ${count('B', k)}`
  const missing = !count('A', 0) ? 'Añade a alguien en Aliados.' : !count('B', 0) ? 'Añade a alguien en Enemigos.' : all.length < units.length ? 'Cargando fichas…' : count('A', span) + count('B', span) > 16 ? 'Caben 16 combatientes como mucho.' : all.some((r) => !r.chosen.length) ? 'A alguien le falta un ataque.' : ''

  // Cuantos más pelean, más tarda cada combate: el tope mantiene la espera en segundos.
  const most = Math.min(5000, Math.floor(16000 / Math.max(2, count('A', span) + count('B', span)))), times = Math.min(runs, most)
  const field = (k: number, swap?: Ready) => all.flatMap((r) => members(swap && swap.unit.key === r.unit.key ? swap : r, size(r, k), scene))

  const run = async () => {
    const out: Shown[] = []
    try {
      for (let k = 0; k <= span; k++) { setBusy(span ? `Simulando ${label(k)}…` : 'Simulando…'); const was = last.length === span + 1 && last[k]?.r.label === label(k) ? last[k].r : undefined; out.push({ size: k, was, r: { ...(await fight(field(k), times, +scene.hide)), label: label(k) } }) }
      last = out; setRes(out); setAt(0)
      requestAnimationFrame(() => document.querySelector('.lab')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
    } catch (e) { toast((e as Error).message, true) } finally { setBusy('') }
  }
  // Lo que se le puede quitar a cada uno para ver cuánto pesa: la primera prueba es sin quitar nada.
  const probes = (k: number) => missing ? [] : all.map((r) => {
    const go = (swap?: Ready) => (n: number) => fight(field(k, swap), Math.min(n, most), +scene.hide, '7')
    const on = r.v ? (r.v.sheet.gear_json as Gear[]).filter((g) => g.on) : []
    const list: Probe[] = [{ name: '', from: '', run: go() }, ...r.moves.filter((m) => uses(r.unit, m)).map((m) => ({ name: m.name, from: m.from === r.name ? '' : m.from, run: go({ ...r, moves: r.moves.filter((x) => x.id !== m.id) }) })),
      ...on.map((g) => ({ name: g.name, from: KIND[g.kind], run: async (n: number) => { const [v] = await callSheets([{ id: r.unit.ref, key: r.unit.key, puesto: on.filter((x) => x.id !== g.id).map((x) => x.id) }]), x = prepare(r.unit, { ...world, sheets: { ...byKey, [r.unit.key]: v } })!; return go(x)(n) } }))]
    return { key: `${r.unit.side}${r.unit.key}`, name: r.name, list }
  }).filter((p) => p.list.length > 1)

  const team = (s: 'A' | 'B') => <section className={`lab-side side-${s}`} aria-label={SIDES[s]}>
    <h2>{SIDES[s]}</h2>
    <div className="lab-add">
      <Pick label="Añadir personaje" empty={persons.length ? 'Elige' : 'Aún no hay hojas'} value="" options={persons} onChange={(v) => v && add(s, 'pj', v, persons.find(([k]) => k === v)![1])} />
      <Pick label="Añadir criatura" empty="Elige" value="" options={beasts.flatMap((b) => b.forms.map((f, k): [string, string] => [`${b.slug}/${k}`, `${b.name}${f.stage ? ` (${f.stage})` : ''}, ${LEVELS[f.level].toLowerCase()}`]))} onChange={(v) => v && add(s, 'bestia', v, '')} />
      <button className="link" onClick={() => add(s, 'mano', '', 'Combatiente')}>Escribir a mano</button>
    </div>
    <ul className="lab-units">{units.map((u, i) => u.side === s && <li key={u.key}>{ready[i] ? <UnitCard r={ready[i]!} put={put} drop={() => setUnits(units.filter((x) => x.key !== u.key))} kinds={Object.keys(rules.tipos_de_dano)} rivals={all.filter((r) => r.unit.side !== s).map((r): [string, string] => [`${r.unit.key}|${r.name}`, r.name])} foods={world.foods} quick={scene.quick} base={scene.land === s} /> : <Load />}</li>)}</ul>
  </section>

  const shown = res[Math.min(at, res.length - 1)]
  return <Page title="Laboratorio" intro="Enfrenta personajes y criaturas cientos de veces con las reglas actuales. No cambia nada de tu mundo.">
    <div className="lab-sides">{team('A')}{team('B')}</div>
    <section className="lab-scene" aria-label="Escena"><h2>Escena</h2><div className="cols three">
      <Pick label="Distancia al empezar" value={scene.far} options={[['0', '0 metros (regla)'], ['1', '1 metro'], ['2', '2 metros'], ['3', '3 metros'], ['5', '5 metros']]} onChange={(far) => set({ far })} />
      <Pick label="Escondites" value={scene.hide} options={[['0', 'No hay'], ['5', 'Sencillos (5)'], ['10', 'Regulares (10)'], ['15', 'Difíciles (15)'], ['20', 'Legendarios (20)']]} onChange={(hide) => set({ hide: hide || '0' })} />
      <Pick label="Territorio" value={scene.land} options={[['', 'De nadie'], ['A', 'De los aliados'], ['B', 'De los enemigos']]} onChange={(land) => set({ land: land as Place['land'] })} />
      <Pick label="Entrar en sigilo cuesta" value={scene.quick ? 'menor' : ''} options={[['', 'La acción regular (regla)'], ['menor', 'La acción menor']]} onChange={(x) => set({ quick: x === 'menor' })} />
      <Pick label="Momento" value={scene.night ? 'noche' : ''} options={[['', 'De día'], ['noche', 'De noche']]} onChange={(x) => set({ night: x === 'noche' })} />
      <Num label="Combates" min={1} max={5000} value={runs} onChange={(v) => setRuns(Math.max(1, Math.min(5000, v)))} /></div>
      <div className="row lab-go"><button className="primary" disabled={!!busy || !!missing} onClick={() => void run()}>{busy || (span ? `Simular ${span + 1} tamaños` : 'Simular')}</button><span className="muted" role="status">{missing || `${span ? `De ${label(0)} a ${label(span)}` : label(0)}${times < runs ? `. Con tantos, ${times.toLocaleString('es')} combates como mucho` : ''}`}</span></div></section>
    {shown && <section className="lab">
      {res.length > 1 && <table className="plain lab-sizes"><thead><tr><th>Combate</th><th>Ganan los aliados</th><th>Rondas</th></tr></thead><tbody>{res.map(({ r }, k) => <tr key={k} className={k === at ? 'now' : ''}><td><button className="link" aria-pressed={k === at} onClick={() => setAt(k)}>{r.label}</button></td><td><span className="meter-line"><i style={{ width: pct(r.wins[0], r.runs).replace(' ', '') }} /></span> {pct(r.wins[0], r.runs)}</td><td>{r.rounds.median}</td></tr>)}</tbody></table>}
      <Outcome key={shown.r.seed} r={shown.r} was={shown.was} probes={probes(Math.min(shown.size, span))} again={() => fight(field(Math.min(shown.size, span)), 1, +scene.hide)} />
    </section>}
  </Page>
}

