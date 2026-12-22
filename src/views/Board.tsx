import { type PointerEvent as PE, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { act, remove, type Row, useData, useDraft } from '../api'
import { tween, useLeave } from '../motion'
import { Confirm, DayPick, dayText, go, Load, opts, Pick, Saved, Text, useCalendar } from '../ui'

type P = { x: number; y: number }
type View = P & { k: number }
const W = 236, H = 108, PORT = 30, GAP_X = 400, GAP_Y = 146
const KINDS: [string, string][] = [['suceso', 'Acontecimiento'], ['decision', 'Decisión'], ['meta', 'Meta'], ['final', 'Final']]
const ALL: [string, string][] = [['origen', 'Origen'], ...KINDS]
const STATES: [string, string][] = [['ocurrido', 'Ya ocurrió'], ['posible', 'Podría pasar'], ['descartado', 'Camino no tomado']]
const SHAPE: Record<string, string> = { origen: 'M8 1l2 5 5 2-5 2-2 5-2-5-5-2 5-2z', suceso: 'M8 2a6 6 0 1 0 .01 0z', decision: 'M8 1l7 7-7 7-7-7z', meta: 'M8 2l7 12H1z', final: 'M2 2h12v12H2z' }
const Glyph = ({ k }: { k: string }) => <svg className="glyph" viewBox="0 0 16 16" aria-hidden="true"><path d={SHAPE[k]} /></svg>
const curve = (a: P, b: P) => { const d = Math.max(50, Math.abs(b.x - a.x) / 2); return `M${a.x} ${a.y}C${a.x + d} ${a.y} ${b.x - d} ${b.y} ${b.x} ${b.y}` }

/** Sigue el puntero desde que se pulsa hasta que se suelta, aunque salga del elemento. */
function track(e: PE, move: (e: PointerEvent) => void, up: (e: PointerEvent, cancelled: boolean) => void) {
  const id = e.pointerId, m = (x: PointerEvent) => { if (x.pointerId === id) move(x) }
  const u = (x: PointerEvent) => { if (x.pointerId !== id) return; removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); up(x, x.type === 'pointercancel') }
  addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('pointercancel', u)
}

export function Board({ who, name }: { who: string; name: string }) {
  const blocks = useData<Row[]>('list', { table: 'blocks', where: { character_id: who } }).data, links = useData<Row[]>('list', { table: 'block_links', where: { character_id: who } }).data
  const events = useData<Row[]>('timeline').data ?? [], parts = useData<Row[]>('list', { table: 'event_participants', where: { entity_id: who } }).data ?? []
  const scenes = useData<Row[]>('list', { table: 'scenes' }).data ?? [], cast = useData<Row[]>('list', { table: 'scene_cast', where: { entity_id: who } }).data ?? []
  const cal = useCalendar()
  const box = useRef<HTMLDivElement>(null), fingers = useRef(new Map<number, P>()), fitted = useRef(false)
  const [v, setV] = useState<View>({ x: 60, y: 80, k: 1 })
  const [over, setOver] = useState<Record<string, P>>({}) // posiciones aún sin confirmar
  const [sel, setSel] = useState<string>()
  const [wire, setWire] = useState<{ from: string; to: P }>()
  const [carry, setCarry] = useState<{ title: string; kind: string; x: number; y: number }>()
  const [held, setHeld] = useState<string[]>([])
  const [whole, setWhole] = useState(false)
  const now = useRef({ v, blocks, links, over })
  now.current = { v, blocks, links, over }
  const pos = (b: Row): P => over[b.id] ?? { x: b.x, y: b.y }
  const place = (id: string): P => { const b = now.current.blocks?.find((x) => x.id === id); return now.current.over[id] ?? { x: b?.x ?? 0, y: b?.y ?? 0 } }

  // Una posición provisional se olvida cuando el mundo ya la tiene.
  useEffect(() => { if (blocks) setOver((o) => { const n = Object.entries(o).filter(([id, p]) => blocks.some((b) => b.id === id && (b.x !== p.x || b.y !== p.y))); return n.length === Object.keys(o).length ? o : Object.fromEntries(n) }) }, [blocks])

  const world = (cx: number, cy: number): P => { const r = box.current!.getBoundingClientRect(), { v } = now.current; return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k } }
  const zoom = useCallback((f: number, cx?: number, cy?: number) => setV((o) => { const r = box.current!.getBoundingClientRect(), k = Math.min(1.8, Math.max(0.25, o.k * f)), x = (cx ?? r.left + r.width / 2) - r.left, y = (cy ?? r.top + r.height / 2) - r.top; return { k, x: x - ((x - o.x) * k) / o.k, y: y - ((y - o.y) * k) / o.k } }), [])
  const fit = useCallback((ps: P[], glide = true) => {
    const r = box.current?.getBoundingClientRect()
    if (!r?.width || !ps.length) return
    const x0 = Math.min(...ps.map((p) => p.x)), y0 = Math.min(...ps.map((p) => p.y)), w = Math.max(...ps.map((p) => p.x)) + W - x0, h = Math.max(...ps.map((p) => p.y)) + H - y0
    const k = Math.min(1, Math.max(0.25, Math.min((r.width - 110) / w, (r.height - 90) / h))), t = [(r.width - w * k) / 2 - x0 * k, (r.height - h * k) / 2 - y0 * k, k], o = now.current.v
    if (glide) tween([o.x, o.y, o.k], t, 480, ([x, y, k]) => setV({ x, y, k })); else setV({ x: t[0], y: t[1], k })
  }, [])
  useEffect(() => { if (blocks && !fitted.current && box.current) { fitted.current = true; fit(blocks, false) } }, [blocks, fit])
  // La rueda recorre el tablero; con Ctrl (o pellizcando el panel táctil) acerca y aleja.
  const ready = !!blocks && !!links
  useEffect(() => {
    const n = box.current
    if (!n) return
    const w = (e: WheelEvent) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY / 220), e.clientX, e.clientY); else setV((o) => ({ ...o, x: o.x - e.deltaX, y: o.y - e.deltaY })) }
    n.addEventListener('wheel', w, { passive: false })
    return () => n.removeEventListener('wheel', w)
  }, [ready, zoom])

  const after = useMemo(() => { const m = new Map<string, string[]>(); for (const l of links ?? []) m.set(l.from_id, [...(m.get(l.from_id) ?? []), l.to_id]); return m }, [links])
  const reach = (id: string, step: (id: string) => string[]) => { const s = new Set<string>(), q = [id]; while (q.length) for (const n of step(q.pop()!)) if (!s.has(n)) { s.add(n); q.push(n) } return s }
  if (!blocks || !links) return <Load />
  const route = sel ? reach(sel, (i) => links.filter((l) => l.to_id === i).map((l) => l.from_id)).add(sel) : undefined

  const pan = (e: PE) => {
    if (e.button && e.pointerType === 'mouse' && e.button !== 1) return
    const f = fingers.current, start = { x: e.clientX, y: e.clientY }, r = box.current!.getBoundingClientRect()
    f.set(e.pointerId, start)
    const shape = () => { const p = [...f.values()].slice(0, 2); return { x: p.reduce((n, a) => n + a.x, 0) / p.length - r.left, y: p.reduce((n, a) => n + a.y, 0) / p.length - r.top, d: p[1] ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 1 } }
    track(e, (m) => { const a = shape(); f.set(m.pointerId, { x: m.clientX, y: m.clientY }); const b = shape(); setV((o) => { const k = Math.min(1.8, Math.max(0.25, (o.k * b.d) / a.d)); return { k, x: b.x - ((a.x - o.x) * k) / o.k, y: b.y - ((a.y - o.y) * k) / o.k } }) },
      (m) => { f.delete(m.pointerId); if (Math.hypot(m.clientX - start.x, m.clientY - start.y) < 5) setSel(undefined) })
  }
  const commit = async (moved: Record<string, P>, label: string) => { setOver((o) => ({ ...o, ...moved })); if (!(await act('save.many', { label, rows: Object.entries(moved).map(([id, p]) => ({ table: 'blocks', row: { id, ...p } })) }))) setOver({}) }
  const round = (p: P): P => ({ x: Math.round(p.x), y: Math.round(p.y) })
  const grab = (e: PE, b: Row) => {
    if (e.button) return
    e.stopPropagation()
    const ids = [b.id, ...(whole || e.shiftKey ? reach(b.id, (i) => after.get(i) ?? []) : [])], from = ids.map(place), x = e.clientX, y = e.clientY
    let moved: Record<string, P> | undefined
    track(e, (m) => { const d = { x: m.clientX - x, y: m.clientY - y }; if (!moved && Math.hypot(d.x, d.y) < 5) return; const k = now.current.v.k; moved = Object.fromEntries(ids.map((id, i) => [id, { x: from[i].x + d.x / k, y: from[i].y + d.y / k }])); setHeld(ids); setOver((o) => ({ ...o, ...moved })) },
      (_, no) => { setHeld([]); if (!moved) return no ? undefined : setSel(b.id); if (no) return setOver({}); void commit(Object.fromEntries(Object.entries(moved).map(([i, p]) => [i, round(p)])), ids.length > 1 ? 'Mover una rama' : `Mover «${b.title}»`) })
  }
  const add = async (row: Row, p: P, from?: string) => {
    const id = crypto.randomUUID(), rows: Row[] = [{ table: 'blocks', row: { id, character_id: who, ...row, ...round(p) } }]
    if (from) rows.push({ table: 'block_links', row: { character_id: who, from_id: from, to_id: id } })
    if (await act('save.many', { label: `Bloque: ${row.title}`, rows })) setSel(id)
  }
  const next = (b: Row) => { const kids = (after.get(b.id) ?? []).map(place), p = place(b.id); return add({ kind: 'suceso', title: 'Qué pasa después' }, { x: p.x + GAP_X, y: kids.length ? Math.max(...kids.map((k) => k.y)) + GAP_Y : p.y }, b.id) }
  const pull = (e: PE, b: Row) => {
    if (e.button) return
    e.stopPropagation(); e.preventDefault()
    const x = e.clientX, y = e.clientY
    track(e, (m) => { if (Math.hypot(m.clientX - x, m.clientY - y) > 5) setWire({ from: b.id, to: world(m.clientX, m.clientY) }) }, (m, no) => {
      setWire(undefined)
      if (no) return
      if (Math.hypot(m.clientX - x, m.clientY - y) <= 5) return void next(b)
      const hit = document.elementFromPoint(m.clientX, m.clientY)
      const to = hit?.closest<HTMLElement>('[data-block]')?.dataset.block
      if (to === b.id) return
      if (to) void act('save', { table: 'block_links', row: { character_id: who, from_id: b.id, to_id: to }, label: 'Unir bloques' })
      else if (hit && box.current!.contains(hit)) { const p = world(m.clientX, m.clientY); void add({ kind: 'suceso', title: 'Qué pasa después' }, { x: p.x, y: p.y - PORT }, b.id) }
    })
  }
  const middle = (): P => { const r = box.current!.getBoundingClientRect(), p = world(r.left + r.width / 2, r.top + r.height / 2), at = { x: p.x - W / 2, y: p.y - H / 2 }; while (blocks.some((b) => Math.abs(pos(b).x - at.x) < 40 && Math.abs(pos(b).y - at.y) < 40)) { at.x += 44; at.y += 44 } return at }
  const bring = (row: Row) => (e: PE) => {
    if (e.button) return
    const x = e.clientX, y = e.clientY
    let on = false
    track(e, (m) => { on ||= Math.hypot(m.clientX - x, m.clientY - y) > 6; if (on) setCarry({ title: row.title, kind: row.kind, x: m.clientX, y: m.clientY }) }, (m, no) => {
      setCarry(undefined)
      const r = box.current!.getBoundingClientRect()
      if (!no && on && m.clientX > r.left && m.clientX < r.right && m.clientY > r.top && m.clientY < r.bottom) { const p = world(m.clientX, m.clientY); void add(row, { x: p.x - W / 2, y: p.y - PORT }) }
      if (on) addEventListener('click', (c) => { c.stopPropagation(); c.preventDefault() }, { capture: true, once: true, signal: AbortSignal.timeout(50) })
    })
  }
  const keys = (e: React.KeyboardEvent, b: Row) => {
    if (e.target !== e.currentTarget) return
    const d: Record<string, [number, number]> = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }
    if (d[e.key]) { e.preventDefault(); const p = place(b.id); void commit({ [b.id]: { x: p.x + d[e.key][0], y: p.y + d[e.key][1] } }, `Mover «${b.title}»`) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(b.id) } else if (e.key === 'Escape') setSel(undefined)
  }
  const tidy = () => {
    const to = arrange(blocks, links), ids = Object.keys(to), from = ids.flatMap((i) => { const p = place(i); return [p.x, p.y] }), end = ids.flatMap((i) => [to[i].x, to[i].y])
    tween(from, end, 520, (n) => setOver(Object.fromEntries(ids.map((id, i) => [id, { x: n[2 * i], y: n[2 * i + 1] }]))), () => void commit(to, 'Ordenar la trama'))
    fit(Object.values(to))
  }
  const loose = [...events.filter((e) => e.status !== 'descartado' && parts.some((p) => p.event_id === e.id) && !blocks.some((b) => b.event_id === e.id)).map((e) => ({ key: e.id, note: dayText(cal, e.day), row: { kind: 'suceso', state: e.status === 'rumor' ? 'posible' : 'ocurrido', title: e.title, body: e.description === e.title ? '' : e.description, day: e.day, event_id: e.id } })),
    ...scenes.filter((s) => cast.some((c) => c.scene_id === s.id) && !blocks.some((b) => b.scene_id === s.id)).map((s) => ({ key: s.id, note: 'Escena', row: { kind: 'suceso', state: 'ocurrido', title: s.title, day: s.day, scene_id: s.id } }))]
  const chosen = blocks.find((b) => b.id === sel)
  return <div className={chosen ? 'board with-form' : 'board'}>
    <aside className="tray"><h2 className="hidden">Bandeja de bloques</h2>{KINDS.map(([k, t]) => <button key={k} className={`piece k-${k}`} onPointerDown={bring({ kind: k, title: t === 'Acontecimiento' ? 'Acontecimiento nuevo' : `${t} ${t === 'Final' ? 'posible' : 'nueva'}` })} onClick={() => void add({ kind: k, title: t === 'Acontecimiento' ? 'Acontecimiento nuevo' : `${t} ${t === 'Final' ? 'posible' : 'nueva'}` }, middle())}><Glyph k={k} />{t}</button>)}
      {loose.length > 0 && <><h3>De tu mundo</h3>{loose.map((l) => <button key={l.key} className="piece world" onPointerDown={bring(l.row)} onClick={() => void add(l.row, middle())}><Glyph k="suceso" /><span>{l.row.title}<small>{l.note}</small></span></button>)}</>}</aside>
    <div className="canvas" ref={box} onPointerDown={pan} style={{ backgroundPosition: `${v.x}px ${v.y}px`, backgroundSize: `${28 * v.k * (v.k < 0.6 ? 2 : 1)}px ${28 * v.k * (v.k < 0.6 ? 2 : 1)}px` }} role="group" aria-label={`Trama de ${name}`}>
      <div className="layer" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.k})` }}>
        <svg className="wires" width="1" height="1" aria-hidden="true">{links.map((l) => { const a = blocks.find((b) => b.id === l.from_id), b = blocks.find((x) => x.id === l.to_id); if (!a || !b) return null; const p = pos(a), q = pos(b), d = curve({ x: p.x + W, y: p.y + PORT }, { x: q.x, y: q.y + PORT }); return <path key={l.id} d={d} className={`wire ${a.state === 'ocurrido' && b.state === 'ocurrido' ? 'lived' : b.state === 'descartado' || a.state === 'descartado' ? 'lost' : ''} ${route?.has(l.from_id) && route.has(l.to_id) ? 'route' : ''}`} /> })}
          {wire && <path className="wire pulling" d={curve({ x: place(wire.from).x + W, y: place(wire.from).y + PORT }, wire.to)} />}</svg>
        {links.filter((l) => l.label).map((l) => { const p = place(l.from_id), q = place(l.to_id); return <button key={l.id} className="wire-label" style={{ left: (p.x + W + q.x) / 2, top: (p.y + q.y) / 2 + PORT }} onPointerDown={(e) => e.stopPropagation()} onClick={() => setSel(l.from_id)}>{l.label}</button> })}
        {blocks.map((b) => { const p = pos(b); return <Tile key={b.id} b={b} cls={`${sel === b.id ? 'sel' : ''} ${held.includes(b.id) ? 'held' : ''}`} p={p} when={b.day == null ? '' : dayText(cal, b.day)} onGrab={(e) => grab(e, b)} onKeys={(e) => keys(e, b)} onPull={(e) => pull(e, b)} onNext={() => void next(b)} /> })}</div>
      {!blocks.length && <div className="blank"><strong>La trama está en blanco</strong><button className="primary" onPointerDown={(e) => e.stopPropagation()} onClick={() => void add({ kind: 'origen', state: 'ocurrido', title: `Origen de ${name}` }, { x: 0, y: 0 })}>Empezar por el origen</button></div>}
      {blocks.length === 1 && !chosen && <p className="hint">Arrastra un bloque hasta aquí, o tira del rombo de un bloque para abrir una rama.</p>}
      <div className="lens" onPointerDown={(e) => e.stopPropagation()}><button aria-label="Alejar" onClick={() => zoom(1 / 1.25)}>−</button><button onClick={() => fit(blocks.map(pos))}>Ver todo</button><button aria-label="Acercar" onClick={() => zoom(1.25)}>+</button><button disabled={blocks.length < 2} onClick={tidy}>Ordenar</button><label className="check"><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} />Mover con su rama</label></div>
    </div>
    {chosen && <Form key={chosen.id} b={chosen} who={who} blocks={blocks} links={links} scenes={scenes} onNext={() => void next(chosen)} onSel={setSel} />}
    {carry && <div className="tile carry" style={{ left: carry.x, top: carry.y }}><header><Glyph k={carry.kind} /></header><strong>{carry.title}</strong></div>}
  </div>
}

function Tile({ b, cls, p, when, onGrab, onKeys, onPull, onNext }: { b: Row; cls: string; p: P; when: string; onGrab: (e: PE) => void; onKeys: (e: React.KeyboardEvent) => void; onPull: (e: PE) => void; onNext: () => void }) {
  const ref = useLeave<HTMLDivElement>([{ opacity: 1 }, { opacity: 0, transform: 'scale(.86)' }], 180)
  return <div ref={ref} data-block={b.id} className={`tile s-${b.state} ${cls}`} style={{ transform: `translate(${p.x}px, ${p.y}px)` }} tabIndex={0} role="group" aria-label={`${ALL.find(([k]) => k === b.kind)![1]}: ${b.title}`} onPointerDown={onGrab} onKeyDown={onKeys}>
    <div className="tile-in"><header><Glyph k={b.kind} /><small>{when || ALL.find(([k]) => k === b.kind)![1]}</small></header><strong>{b.title}</strong><p>{b.body}</p></div>
    <button className="port" aria-label={`Continuar desde ${b.title}`} title="Pulsa para continuar o arrastra para unir" onPointerDown={onPull} onClick={(e) => { if (!e.detail) onNext() }} /></div>
}

function Form({ b, who, blocks, links, scenes, onNext, onSel }: { b: Row; who: string; blocks: Row[]; links: Row[]; scenes: Row[]; onNext: () => void; onSel: (id?: string) => void }) {
  const { draft, set, state, flush } = useDraft('blocks', b, `Bloque «${b.title}»`)
  const ref = useLeave<HTMLElement>([{ opacity: 1 }, { opacity: 0, transform: 'translateX(18px)' }])
  const out = links.filter((l) => l.from_id === b.id), from = links.filter((l) => l.to_id === b.id), title = (id: string) => blocks.find((x) => x.id === id)?.title ?? ''
  const toWorld = async () => {
    await flush()
    const id = crypto.randomUUID()
    await act('save.many', { label: `Llevar «${draft.title}» a la cronología`, rows: [{ table: 'events', row: { id, title: draft.title, description: draft.body, day: draft.day } }, { table: 'event_participants', row: { event_id: id, entity_id: who, role: 'presente' } }, { table: 'blocks', row: { id: b.id, event_id: id } }] }, 'Suceso añadido a la cronología como borrador.')
  }
  return <aside className="block-form" ref={ref} aria-label="Bloque elegido"><div className="row between"><Saved s={state} /><button className="quiet" onClick={() => onSel(undefined)}>Cerrar bloque</button></div>
    <Text label="Título del bloque" value={draft.title} onChange={(v) => set({ title: v })} /><Text label="Qué ocurre" rows={6} value={draft.body} onChange={(v) => set({ body: v })} />
    <div className="chips" role="group" aria-label="Estado del bloque">{STATES.map(([k, t]) => <button key={k} aria-pressed={draft.state === k} onClick={() => { set({ state: k }); void flush() }}>{t}</button>)}</div>
    <Pick label="Tipo de bloque" value={draft.kind} options={ALL} onChange={(v) => { set({ kind: v }); void flush() }} /><DayPick label="Fecha" value={draft.day} onChange={(d) => set({ day: d })} />
    <h3>Sigue en</h3>{out.map((l) => <LinkRow key={l.id} l={l} title={title(l.to_id)} onGo={() => onSel(l.to_id)} />)}{!out.length && <p className="muted">Aún no lleva a ningún sitio.</p>}
    <div className="row"><button onClick={onNext}>{out.length ? 'Abrir otra rama' : 'Continuar la historia'}</button></div>
    <Pick label="Unir con un bloque que ya existe" empty="Elige un bloque" value="" options={opts(blocks.filter((x) => x.id !== b.id && !out.some((l) => l.to_id === x.id)), 'title')} onChange={(v) => { if (v) void act('save', { table: 'block_links', row: { character_id: who, from_id: b.id, to_id: v }, label: 'Unir bloques' }) }} />
    {from.length > 0 && <><h3>Viene de</h3>{from.map((l) => <button key={l.id} className="link" onClick={() => onSel(l.from_id)}>{title(l.from_id)}</button>)}</>}
    <h3>En tu mundo</h3>{b.event_id ? <p><a href="#/cronologia">Está en la cronología</a></p> : <button onClick={() => void toWorld()}>Llevar a la cronología</button>}
    {b.scene_id ? <button onClick={() => go(`escritura/${b.scene_id}`)}>Abrir su escena</button> : scenes.length > 0 && <Pick label="Escena donde se cuenta" empty="Ninguna" value="" options={opts(scenes, 'title')} onChange={(v) => { if (v) { set({ scene_id: v }); void flush() } }} />}
    <Confirm ask="Borrar bloque y sus uniones" onYes={() => { onSel(undefined); void remove('blocks', b.id, `Borrar «${b.title}»`) }}>Borrar bloque</Confirm></aside>
}
function LinkRow({ l, title, onGo }: { l: Row; title: string; onGo: () => void }) {
  const { draft, set } = useDraft('block_links', l, `Unión hacia «${title}»`)
  return <div className="link-row"><button className="link" onClick={onGo}>{title}</button><button className="quiet" onClick={() => void remove('block_links', l.id, 'Quitar unión')}>Separar</button><input aria-label={`Condición para llegar a ${title}`} placeholder="Si acepta el pacto…" value={draft.label} onChange={(e) => set({ label: e.target.value })} /></div>
}

/** Coloca la trama de izquierda a derecha: cada paso en su columna y cada rama en su propia franja. */
export function arrange(blocks: Row[], links: Row[]): Record<string, P> {
  const by = [...blocks].sort((a, b) => a.y - b.y || a.x - b.x), ins = new Map<string, string[]>(), outs = new Map<string, string[]>(), depth = new Map<string, number>(), parent = new Map<string, string>()
  for (const l of links) { ins.set(l.to_id, [...(ins.get(l.to_id) ?? []), l.from_id]); outs.set(l.from_id, [...(outs.get(l.from_id) ?? []), l.to_id]) }
  const deep = (id: string): number => { let d = depth.get(id); if (d === undefined) { d = 0; for (const p of ins.get(id) ?? []) { const n = deep(p) + 1; if (n > d) { d = n; parent.set(id, p) } } depth.set(id, d) } return d }
  by.forEach((b) => deep(b.id))
  const out: Record<string, P> = {}
  let row = 0
  const lay = (id: string): number => { const kids = by.filter((b) => parent.get(b.id) === id).map((b) => lay(b.id)), y = kids.length ? (kids[0] + kids.at(-1)!) / 2 : row++ * GAP_Y; out[id] = { x: deep(id) * GAP_X, y: Math.round(y) }; return y }
  by.filter((b) => !parent.has(b.id)).forEach((b) => lay(b.id))
  return out
}
