import { useState } from 'react'
import { type Row, toast, useDraft } from '../api'
import { type Kind, limits, SPELLS, type Thing } from '../catalogo'
import { fold, type Pair } from '../codice'
import { BAGS, COINS, coins, sign } from '../ficha'
import type { Gear } from '../equipo'
import { Block, Forum } from '../foro'
import { Dialog, Field, Load, Num, Pick, Saved, STATS, Text } from '../ui'
import { Facts, useCatalog } from './Codex'
import { GearBlock } from './Gear'
import { groupsOf, KIND_NAME, thingPost } from './Jobs'

type Power = { id: string; kind: Kind; name: string; tag: string; text: string; facts: Pair[]; on: boolean }
const ONE: Record<string, [add: string, on: string, off: string, none: string]> = {
  escaramuza: ['Añadir escaramuza', 'Equipada', 'Equipar', 'Se aprenden practicando y ocupan un hueco por cada 10 de Inteligencia.'],
  magia: ['Añadir magia', 'Preparada', 'Preparar', 'Los documentos aún no traen una lista de hechizos: escribe aquí los que consiga.'],
  requiem: ['Añadir réquiem', 'En repertorio', 'Llevar', 'Las notas del Bardo, por escalas. Cada tier pide más Carisma.'],
  otro: ['Añadir otra cosa', 'Activo', 'Activar', 'Bendiciones, títulos, pactos, mascotas o cualquier recompensa.'],
}
const blank = (kind: Kind): Power => ({ id: crypto.randomUUID(), kind, name: '', tag: kind === 'magia' ? 'Chispa' : '', text: '', facts: [], on: false })

/** Todo lo que el personaje ha ido consiguiendo: mochila, escaramuzas, magias, réquiems y lo demás. */
export function Obtained({ row, v, name }: { row: Row; v: Row; name: string }) {
  const { draft, set, state, flush } = useDraft('sheets', row, 'Hoja de rol')
  const cat = useCatalog().data
  const [add, setAdd] = useState<Kind>(), [edit, setEdit] = useState<Power>(), [item, setItem] = useState<number>()
  const powers = draft.powers_json as Power[], items = draft.items_json as Row[], gear = draft.gear_json as Gear[], stored = gear.filter((g) => !g.on).length
  const lim = limits(v.total, powers, v.owned.map((t: Row) => t.class_name))
  const put = (p: Power) => set({ powers_json: powers.some((x) => x.id === p.id) ? powers.map((x) => (x.id === p.id ? p : x)) : [...powers, p] })
  const change = (i: number, p: Row) => { const a = Array.from({ length: Math.max(items.length, i + 1) }, (_, j) => items[j] ?? { name: '', qty: 1 }); a[i] = { ...a[i], ...p }; while (a.length && !a.at(-1)!.name) a.pop(); set({ items_json: a }) }
  const take = (t: Thing) => {
    if (t.kind !== 'objeto') { put({ ...blank(t.kind), name: t.name, tag: t.kind === 'requiem' ? `T${t.level}` : '', text: t.about, facts: t.facts }); return toast(`${t.name} añadido a ${name}.`) }
    const old = items.findIndex((x) => x.name && fold(x.name) === fold(t.name)), free = items.findIndex((x) => !x.name), at = old >= 0 ? old : free >= 0 ? free : items.length
    change(at, old >= 0 ? { qty: items[old].qty + 1 } : { name: t.name, qty: 1 })
    toast(old >= 0 ? `${t.name}: ahora lleva ${items[old].qty + 1}.` : `${t.name} guardado en el hueco ${at + 1}.`)
  }
  const owned = (t: Thing) => t.kind !== 'objeto' && powers.some((p) => p.kind === t.kind && p.name === t.name)
  const list = add && cat?.things.filter((t) => t.kind === add)
  const count: Record<string, string> = { escaramuza: `${lim.tricks.used} de ${lim.tricks.max} huecos`, magia: lim.spells.filter((s) => s.max).map((s) => `${s.name} ${s.used}/${s.max}`).join(', ') || 'Sin huecos todavía' }
  return <><div className="row between sheet-top"><p className="muted">Los avisos informan de lo que dicen las reglas; nunca te impiden guardar.</p><Saved s={state} /></div>
    {lim.notes.length > 0 && <ul className="warnings">{lim.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
    <div className="thread">
      <GearBlock gear={gear} set={(g) => { set({ gear_json: g }); void flush() }} stats={draft.stats_json} v={v} name={name} things={cat?.things} />
      <Block title="Objetos" note={`${items.filter((x) => x.name).length + stored} de ${draft.bag} huecos`}><div className="row"><button className="primary" onClick={() => setAdd('objeto')}>Añadir objeto</button></div><Bag draft={draft} set={set} change={change} onOpen={setItem} stored={stored} /></Block>
      {(['escaramuza', 'magia', 'requiem', 'otro'] as const).map((k) => { const mine = powers.filter((p) => p.kind === k), [plus, on, off, none] = ONE[k]; return <Block key={k} title={KIND_NAME[k]} note={count[k] ?? (mine.length || undefined)}>
        <div className="row"><button onClick={() => (k === 'escaramuza' || k === 'requiem' ? setAdd(k) : setEdit(blank(k)))}>{plus}</button>{k === 'magia' && lim.spells.some((s) => s.charges) && <small>Cargas por combate: {lim.spells.filter((s) => s.charges).map((s) => `${s.name} ${s.charges < 0 ? 'sin límite' : s.charges}`).join(', ')}.</small>}</div>
        {!mine.length ? <p className="muted">{none}</p> : <ul className="forum">{mine.map((p) => <li key={p.id}><article className={p.on ? 'post worn' : 'post'}>{p.tag && <span className="tags"><span>{k === 'requiem' ? p.tag.replace('T', 'Tier ') : p.tag}</span></span>}<strong className="post-title">{p.name}</strong>{p.text && <span className="pre">{p.text}</span>}{p.facts.length > 0 && <Facts rows={p.facts} />}
          <div className="row post-acts"><button aria-pressed={p.on} onClick={() => put({ ...p, on: !p.on })}>{p.on ? on : off}</button><button className="quiet" onClick={() => setEdit(p)}>Editar</button><button className="quiet" aria-label={`Quitar ${p.name}`} onClick={() => set({ powers_json: powers.filter((x) => x.id !== p.id) })}>Quitar</button></div></article></li>)}</ul>}</Block> })}
    </div>
    {add && <Dialog title={ONE[add]?.[0] ?? 'Añadir objeto'} onClose={() => setAdd(undefined)} wide>{!list ? <Load /> : <Forum key={add} find="Buscar en el catálogo" posts={list.map((t) => thingPost(t, <button disabled={owned(t)} aria-label={`Añadir ${t.name}`} onClick={() => take(t)}>{owned(t) ? 'Ya lo tiene' : 'Añadir'}</button>))} filters={[{ name: 'Tipo', all: 'Todo', values: groupsOf(list).length > 1 ? groupsOf(list) : [] }]} none="No está en tus documentos">
      <li><button className="post own" onClick={() => { const k = add; setAdd(undefined); if (k === 'objeto') { const free = items.findIndex((x) => !x.name); setItem(free >= 0 ? free : items.length) } else setEdit(blank(k)) }}><strong className="post-title">Escribir uno propio</strong><span>Para lo que inventes o te den fuera de los documentos.</span></button></li></Forum>}</Dialog>}
    {edit && <PowerForm p={edit} onClose={() => setEdit(undefined)} onSave={(p) => { put(p); setEdit(undefined) }} />}
    {item !== undefined && <ItemForm it={items[item] ?? { name: '', qty: 1 }} known={cat?.things.find((t) => t.kind === 'objeto' && items[item]?.name && fold(t.name) === fold(items[item].name))} onClose={() => setItem(undefined)} onSave={(p) => { change(item, p); setItem(undefined) }} />}
  </>
}

function PowerForm({ p, onClose, onSave }: { p: Power; onClose: () => void; onSave: (p: Power) => void }) {
  const [d, setD] = useState(p), f = (k: string) => d.facts.find(([x]) => x === k)?.[1] ?? ''
  const fact = (k: string, x: string) => setD({ ...d, facts: d.facts.some(([n]) => n === k) ? d.facts.map((r): Pair => (r[0] === k ? [k, x] : r)) : [...d.facts, [k, x]] })
  const keys = [...new Set([...d.facts.map(([k]) => k), ...(p.kind === 'escaramuza' ? ['Condiciones', 'Reacción'] : p.kind === 'otro' ? [] : ['Efecto', 'Acción', 'Recarga'])])]
  return <Dialog title={p.name || ONE[p.kind][0]} onClose={onClose}><Text label="Nombre" value={d.name} onChange={(name) => setD({ ...d, name })} />
    {p.kind === 'magia' ? <Pick label="Categoría" value={d.tag} options={SPELLS.map((s) => [s, s])} onChange={(tag) => setD({ ...d, tag })} /> : p.kind === 'requiem' ? <Pick label="Tier" empty="Sin tier" value={d.tag} options={['T1', 'T2', 'T3'].map((s) => [s, s.replace('T', 'Tier ')])} onChange={(tag) => setD({ ...d, tag })} /> : p.kind === 'otro' ? <Text label="Tipo" placeholder="Bendición, título, mascota" value={d.tag} onChange={(tag) => setD({ ...d, tag })} /> : null}
    <Text label="Descripción" rows={3} value={d.text} onChange={(text) => setD({ ...d, text })} />{keys.map((k) => <Text key={k} label={k} rows={/^(Efecto|Condiciones|Reacción)$/.test(k) ? 3 : undefined} value={f(k)} onChange={(x) => fact(k, x)} />)}
    <button className="primary" disabled={!d.name.trim()} onClick={() => onSave({ ...d, name: d.name.trim(), facts: d.facts.filter(([, x]) => x.trim()) })}>Guardar</button></Dialog>
}

function ItemForm({ it, known, onClose, onSave }: { it: Row; known?: Thing; onClose: () => void; onSave: (p: Row) => void }) {
  const [d, setD] = useState<Row>({ note: '', bonuses: {}, on: false, ...it })
  return <Dialog title={it.name || 'Objeto propio'} onClose={onClose}><div className="cols"><Text label="Nombre" value={d.name} onChange={(name) => setD({ ...d, name })} /><Num label="Cantidad" min={1} value={d.qty} onChange={(n) => setD({ ...d, qty: Math.max(1, n) })} /></div>
    {known && <div className="note">{known.about && <p>{known.about}</p>}<Facts rows={known.facts} /></div>}
    <Text label="Descripción o efecto" rows={3} value={d.note} onChange={(note) => setD({ ...d, note })} />
    <fieldset className="field"><legend>Bonos fijos al llevarlo puesto</legend><div className="cols three">{STATS.map((s) => <Num key={s} label={s} value={d.bonuses[s] ?? 0} onChange={(n) => setD({ ...d, bonuses: { ...d.bonuses, [s]: n } })} />)}</div></fieldset>
    <label className="check"><input type="checkbox" checked={!!d.on} onChange={(e) => setD({ ...d, on: e.target.checked })} />Lo lleva puesto</label>
    <div className="row"><button className="primary" disabled={!d.name.trim()} onClick={() => onSave({ ...d, name: d.name.trim(), bonuses: Object.fromEntries(Object.entries(d.bonuses).filter(([, n]) => n)) })}>Guardar objeto</button>{it.name && <button className="quiet" onClick={() => onSave({ name: '', qty: 1, note: '', bonuses: {}, on: false })}>Vaciar hueco</button>}</div></Dialog>
}

function Bag({ draft, set, change, onOpen, stored }: { stored: number; draft: Row; set: (p: Row) => void; change: (i: number, p: Row) => void; onOpen: (i: number) => void }) {
  const m = coins(draft.money), items = draft.items_json as Row[], bag = BAGS.find(([n]) => n === draft.bag), n = Math.max(draft.bag, items.length)
  const bonus = (it: Row) => Object.entries((it.bonuses ?? {}) as Record<string, number>).map(([s, x]) => `${sign(x)} ${s}`).join(', ')
  return <><ul className="bag">{Array.from({ length: n }, (_, i) => { const it = items[i]; return <li key={i} className={it?.name ? (it.on ? 'full worn' : 'full') : ''}><input aria-label={`Hueco ${i + 1}`} placeholder="Vacío" value={it?.name ?? ''} onChange={(e) => change(i, { name: e.target.value })} />{it?.name && <><input type="number" min={1} aria-label={`Cantidad en el hueco ${i + 1}`} value={it.qty} onChange={(e) => { if (Number.isFinite(e.target.valueAsNumber)) change(i, { qty: Math.max(1, Math.trunc(e.target.valueAsNumber)) }) }} />{(it.on || bonus(it)) && <small>{[it.on && 'Puesto', bonus(it)].filter(Boolean).join(', ')}</small>}<button className="quiet" aria-label={`Detalles de ${it.name}`} onClick={() => onOpen(i)}>Detalles</button></>}</li> })}</ul>
    {stored > 0 && <p className="muted">El equipo que no lleva puesto ocupa {stored} {stored === 1 ? 'hueco' : 'huecos'} más.</p>}
    {items.filter((x) => x.name).length + stored > draft.bag && <p className="warn">Lleva más objetos que huecos.</p>}
    <div className="row end"><Field label="Tipo de mochila">{(id) => <select id={id} value={draft.bag} onChange={(e) => set({ bag: +e.target.value })}>{!bag && <option value={draft.bag}>{draft.bag} huecos</option>}{BAGS.map(([k, t]) => <option key={k} value={k}>{t}, {k} huecos</option>)}</select>}</Field></div>
    {bag && <small>Hasta {bag[2]} materiales iguales por hueco. El equipo ocupa un hueco entero.</small>}
    <div className="purse">{COINS.map(([k]) => <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>{(id) => <input id={id} type="number" min={0} value={m[k]} onChange={(e) => { const x = { ...m, [k]: Math.max(0, Math.trunc(e.target.valueAsNumber || 0)) }; set({ money: COINS.reduce((a, [c, v]) => a + x[c] * v, 0) }) }} />}</Field>)}</div>
    <Text label="Notas del inventario" rows={3} value={draft.inventory} onChange={(x) => set({ inventory: x })} /></>
}
