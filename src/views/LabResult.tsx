// Lo que cuenta una simulación: quién gana, cómo baja la vida, de dónde sale el daño y qué aporta cada cosa.
import { type PointerEvent, useMemo, useState } from 'react'
import { call, type Row, toast } from '../api'

export const num = (x: number, d = 1) => x.toLocaleString('es', { maximumFractionDigits: d })
export const pct = (x: number, of: number) => `${Math.round((100 * x) / of)} %`
const share = (r: Row) => (100 * r.wins[0]) / r.runs
/** Cuánto puede bailar un porcentaje por puro azar, en puntos. */
const margin = (r: Row) => { const p = r.wins[0] / r.runs; return Math.max(1, Math.round(196 * Math.sqrt((p * (1 - p)) / r.runs))) }

/** Vida media que le queda a cada bando, ronda a ronda. */
function Curve({ r }: { r: Row }) {
  const pts = (r.curve as [number, number][]).slice(0, Math.max(3, r.rounds.p90 + 2)), n = pts.length - 1
  const [at, setAt] = useState<number>()
  if (n < 1) return null
  const W = 640, H = 200, x = (i: number) => (i / n) * W, y = (v: number) => H - v * H
  const line = (k: 0 | 1) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('')
  const move = (e: PointerEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n, Math.round(((e.clientX - b.left) / b.width) * n)))) }
  const step = Math.max(1, Math.ceil(n / 8)), when = (i: number) => i ? `Tras la ronda ${i}` : 'Al empezar'
  return <figure className="life">
    <figcaption><span className="key side-A">Aliados</span><span className="key side-B">Enemigos</span></figcaption>
    <div className="life-in"><div className="life-y" aria-hidden="true"><span>100 %</span><span>50 %</span><span>0 %</span></div>
      <div className="life-plot" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(undefined)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Vida media por ronda. Al final de la ronda ${n}: aliados ${pct(pts[n][0], 1)}, enemigos ${pct(pts[n][1], 1)}`}>
          {[0, 0.5, 1].map((v) => <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} className="grid" />)}{at !== undefined && <line x1={x(at)} x2={x(at)} y1="0" y2={H} className="cross" />}
          <path d={line(0)} className="side-A" /><path d={line(1)} className="side-B" /></svg>
        {at !== undefined && <>{([0, 1] as const).map((k) => <i key={k} className={`dot side-${k ? 'B' : 'A'}`} style={{ left: `${(100 * at) / n}%`, top: `${100 - 100 * pts[at][k]}%` }} />)}
          <div className={`tip${at > n / 2 ? ' left' : ''}`} style={{ left: `${(100 * at) / n}%` }}><b>{when(at)}</b><span>Aliados {pct(pts[at][0], 1)}</span><span>Enemigos {pct(pts[at][1], 1)}</span></div></>}
      </div>
      <div className="life-x" aria-hidden="true">{pts.map((_, i) => i % step === 0 && <span key={i} style={{ left: `${(100 * i) / n}%` }}>{i}</span>)}</div></div>
    <details><summary>Ver la tabla</summary><table className="plain"><thead><tr><th>Ronda</th><th>Aliados</th><th>Enemigos</th></tr></thead><tbody>{pts.map((p, i) => <tr key={i}><td>{i}</td><td>{pct(p[0], 1)}</td><td>{pct(p[1], 1)}</td></tr>)}</tbody></table></details>
  </figure>
}

export type Probe = { name: string; from: string; run: (runs: number) => Promise<Row> }
/** Ventaja de vida al final, en puntos: distingue lo que en un combate muy desigual no cambia quién gana. */
const lead = (r: Row) => { const [a, b] = r.curve.at(-1) as [number, number]; return 100 * (a - b) }
/** Repite el combate quitando una cosa cada vez: la diferencia es lo que aporta. */
function Worth({ r, probes }: { r: Row; probes: { key: string; name: string; list: Probe[] }[] }) {
  const [who, setWho] = useState(probes[0]?.key ?? ''), [busy, setBusy] = useState(''), [out, setOut] = useState<{ name: string; base: Row; rows: { name: string; from: string; r: Row }[] }>()
  const it = probes.find((p) => p.key === who) ?? probes[0]
  if (!it) return null
  const go = async () => {
    // Con más combates la respuesta es más fina, pero hay que repetirlos una vez por cada cosa.
    const runs = Math.max(200, Math.min(800, Math.floor(r.runs))), rows: { name: string; from: string; r: Row }[] = []
    try {
      setBusy('Midiendo el punto de partida…'); const base = await it.list[0].run(runs)
      for (const [i, p] of it.list.slice(1).entries()) { setBusy(`Sin ${p.name} (${i + 1} de ${it.list.length - 1})…`); rows.push({ name: p.name, from: p.from, r: await p.run(runs) }); setOut({ name: it.name, base, rows: [...rows] }) }
    } catch (e) { toast((e as Error).message, true) } finally { setBusy('') }
  }
  // Si casi siempre gana el mismo, cuentan los puntos de vida con que acaba cada bando.
  const even = !!out && share(out.base) >= 8 && share(out.base) <= 92, of = even ? share : lead
  const sum = out?.rows.map((x) => ({ ...x, d: (of(out.base) - of(x.r)) * (it.key.startsWith('B') ? -1 : 1) })).sort((a, b) => b.d - a.d) ?? [], top = Math.max(5, ...sum.map((x) => Math.abs(x.d))), noise = out ? Math.max(2, Math.round(even ? margin(out.base) * 1.4 : 90 / Math.sqrt(out.base.runs))) : 0
  return <section className="worth"><h3>Qué aporta cada cosa</h3>
    <p className="muted">Repite el combate quitándole una habilidad o una pieza cada vez y mira cuánto cambia el resultado.</p>
    <div className="row"><div className="chips" role="group" aria-label="De quién">{probes.map((p) => <button key={p.key} aria-pressed={p.key === it.key} disabled={!!busy} onClick={() => { setWho(p.key); setOut(undefined) }}>{p.name}</button>)}</div><button disabled={!!busy} onClick={() => void go()}>{busy || 'Medir'}</button></div>
    {out && <><ul className="diverge">{sum.map((x) => <li key={x.name + x.from}><span>{x.name}<small className="muted"> {x.from}</small></span><i className={x.d < 0 ? 'less' : ''} style={{ '--w': `${(50 * Math.abs(x.d)) / top}%` } as Row} /><b>{Math.abs(x.d) <= noise ? 'no se nota' : `${x.d > 0 ? '+' : '−'}${num(Math.abs(x.d), 0)} puntos`}</b></li>)}</ul>
      <p className="muted small">{even ? 'Puntos de victoria' : 'Aquí casi siempre gana el mismo bando, así que se mide la ventaja de vida con la que acaba'}. Con {out.base.runs} combates por prueba, una diferencia de {noise} puntos o menos puede ser azar.</p></>}
  </section>
}

/** Una barra por cada cosa que hizo daño. */
const Bars = ({ rows }: { rows: [string, number][] }) => { const all = rows.reduce((n, [, v]) => n + v, 0); return <ul className="lab-by">{rows.map(([k, v]) => <li key={k}><span>{k}</span><i style={{ '--w': `${(100 * v) / rows[0][1]}%` } as Row} /><b>{num(v, 0)} <small>{pct(v, all)}</small></b></li>)}</ul> }

export function Outcome({ r, was, probes, again }: { r: Row; was?: Row; probes: { key: string; name: string; list: Probe[] }[]; again: () => Promise<Row> }) {
  const [a, b, none] = r.wins as number[], [log, setLog] = useState<string[]>(r.sample.log), [busy, setBusy] = useState(false)
  // Las copias de una misma criatura se resumen juntas.
  const groups = useMemo(() => { const g = new Map<string, Row[]>(); for (const m of r.members as Row[]) { const k = m.side + m.grupo; g.set(k, [...(g.get(k) ?? []), m]) } return [...g.values()] }, [r])
  const sum = (l: Row[], k: string) => l.reduce((n, m) => n + m[k], 0), name = (g: Row[]) => g[0].grupo.split('|')[1]
  const total = (g: Row[], k: string) => { const o = new Map<string, number>(); for (const m of g) for (const [n, v] of m[k]) o.set(n, (o.get(n) ?? 0) + v); return [...o].sort((x, y) => y[1] - x[1]) }
  const top = Math.max(1, ...groups.map((g) => sum(g, 'dealt'))), max = Math.max(...r.histogram.map((h: number[]) => h[1])), fled = groups.some((g) => sum(g, 'fled') > 0.004)
  const diff = was ? share(r) - share(was) : 0
  return <>
    <h2>{a === b ? 'Están igualados' : a > b ? `Ganan los aliados ${pct(a, r.runs)} de las veces` : `Ganan los enemigos ${pct(b, r.runs)} de las veces`}</h2>
    <div className="balance" role="img" aria-label={`Aliados ${pct(a, r.runs)}, enemigos ${pct(b, r.runs)}`}><i style={{ flex: a }} /><i style={{ flex: b }} /></div>
    <p>La mitad de los combates terminan en la ronda <b>{r.rounds.median}</b> o antes; ocho de cada diez, entre la {r.rounds.p10} y la {r.rounds.p90}.{!!none && ` ${none} no tuvieron ganador en 100 rondas.`} Con {num(r.runs, 0)} combates, el porcentaje puede bailar {margin(r)} {margin(r) === 1 ? 'punto' : 'puntos'}.</p>
    {was && <p className="was">Antes los aliados ganaban el {pct(was.wins[0], was.runs)}: {Math.abs(diff) <= margin(r) + margin(was) ? 'la diferencia entra en lo que puede ser azar' : <><b>{num(Math.abs(diff), 0)} puntos {diff > 0 ? 'más' : 'menos'}</b> con los cambios</>}.</p>}
    <h3>Cuánta vida les queda</h3><Curve r={r} />
    <h3>Qué hace cada uno, de media por combate</h3>
    <div className="scroll"><table className="plain lab-who"><thead><tr><th>Combatiente</th><th>Sigue en pie</th><th>Daño que hace</th><th>Daño que recibe</th><th>Cura</th><th>Acierta</th><th>Críticos</th><th>Esquiva</th><th>Mayor golpe</th>{fled && <th>Huye</th>}</tr></thead><tbody>{groups.map((g) => <tr key={g[0].side + g[0].grupo} className={`side-${g[0].side}`}><th scope="row">{name(g)}{g.length > 1 && ` ×${g.length}`}</th>
      <td>{g.length > 1 ? `${num(sum(g, 'alive'))} de ${g.length}` : `${Math.round(100 * g[0].alive)} %`}</td><td><span className="meter-line"><i style={{ width: `${(100 * sum(g, 'dealt')) / top}%` }} /></span> {num(sum(g, 'dealt'), 0)}</td><td>{num(sum(g, 'taken'), 0)}</td><td>{num(sum(g, 'healed'), 0)}</td><td>{sum(g, 'tries') ? pct(sum(g, 'lands'), sum(g, 'tries')) : '–'}</td><td>{sum(g, 'tries') ? pct(sum(g, 'crits'), sum(g, 'tries')) : '–'}</td><td>{num(sum(g, 'dodges'))}</td><td>{num(Math.max(...g.map((m) => m.top)), 0)}</td>{fled && <td>{pct(sum(g, 'fled'), g.length)}</td>}</tr>)}</tbody></table></div>
    <div className="lab-pair">{groups.map((g) => { const by = total(g, 'by').filter(([, v]) => v >= 0.5), used = new Map(total(g, 'used')); for (const [k, v] of total(g, 'with')) used.set(`Golpes de ${k}`, v); const d = g.reduce((x, m) => [x[0] + m.rolls[0], x[1] + m.rolls[1]], [0, 0]); return (used.size > 0 || by.length > 0) && <section key={g[0].side + g[0].grupo} className={`side-${g[0].side}`}><h4>{name(g)}</h4>
      {by.length > 0 && <><h5>De dónde sale su daño</h5><Bars rows={by} /></>}
      <h5>Qué usa en cada combate</h5><ul className="lab-used">{[...used].sort((x, y) => y[1] - x[1]).map(([k, v]) => <li key={k}><span>{k}</span> <b>{v < 0.05 ? 'casi nunca' : num(v)}</b></li>)}{d[0] + d[1] > 0 && <li><span>1d2 de autocacería</span> <b>{pct(d[0], d[0] + d[1])} / {pct(d[1], d[0] + d[1])}</b></li>}</ul></section> })}</div>
    <Worth r={r} probes={probes} />
    <h3>Rondas que dura el combate</h3><div className="hist">{r.histogram.map(([k, v]: number[]) => <button key={k} type="button" className="bar" aria-label={`Desde la ronda ${k}: ${v} combates`}><em>{v} combates</em><div><i style={{ height: `${(100 * v) / max}%` }} /></div><span>{k}</span></button>)}</div>
    <details className="log lab-log"><summary>Ver un combate corriente paso a paso</summary>
      <button className="link" disabled={busy} onClick={() => { setBusy(true); void again().then((x) => setLog(x.sample.log), (e: Error) => toast(e.message, true)).finally(() => setBusy(false)) }}>Ver otro combate</button>
      <ol>{log.map((l, i) => <li key={i} className={/^Ronda \d/.test(l) ? 'round' : ''}>{l}</li>)}</ol></details>
    <small className="muted">Semilla {r.seed}. No se simulan los hechizos ni las invocaciones. Las pociones y las plantas no cuentan porque los documentos no dicen qué hacen.</small>
  </>
}
export const run = (members: Row[], runs: number, escondite: number, seed?: string) => call<Row>('lab.battle', { members, runs, escondite, ...(seed && { seed }) })
