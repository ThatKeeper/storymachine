import { type ClipboardEvent, Fragment, useMemo, useRef, useState } from 'react'
import { act, type Row, toast } from '../api'
import type { Thing } from '../catalogo'
import { fold } from '../codice'
import { adds, blankGear, counts, damageOf, defenseOf, halves, type Gear, type Kind, KIND, mineralsFor, pieceNotes, plusOf, QUALITY, range, readGear, rollOf, seal, secondOf, slotsOf, type Type, typeName, typeOf, TYPES, wear, withSecond, wornNotes, writeGear } from '../equipo'
import { die, sign } from '../ficha'
import { Block } from '../foro'
import { CardPhoto, Cover, Photos, upload, useCovers } from '../fotos'
import { Confirm, Dialog, Field, Load, Num, Pick, STATS, Text } from '../ui'

const KINDS = Object.keys(KIND) as Kind[]
const photo = (g: Gear) => `equipo/${g.id}`
async function dropPhotos(g: Gear) { for (const p of (await act<Row[]>('photo.list', { key: photo(g) })) ?? []) await act('delete', { table: 'photos', id: p.id, label: `Quitar fotos de ${g.name || 'una pieza'}` }) }
export const dances = (v: Row) => v.owned.some((t: Row) => fold(t.name) === 'armamento danzante')
export async function rollGear(g: Gear, stats: Row, v: Row, who: string, gear: Gear[]) {
  const expression = rollOf(g, stats, v.bonus, v.dice, gear), r = await act('roll', { expression, sheet_id: '', stats: {}, label: `${g.name} de ${who}` })
  if (r) toast(`${g.name}: ${r.total}${g.kind === 'arma' ? ` de daño ${damageOf(g, dances(v))}` : ' de defensa'} (${expression})`)
}
/** Qué es la pieza y qué aporta. */
function About({ g, v }: { g: Gear; v?: Row }) {
  const t = typeOf(g), sum = adds(g)
  return <>{sum.length > 0 && <span className="gear-sum">{sum.join(', ')}</span>}
    {g.minerals.some((m) => m.name.trim() || m.text.trim()) && <span className="gear-min">{g.minerals.filter((m) => m.name.trim() || m.text.trim()).map((m, i) => <span key={i}><b>{m.name}</b> {m.text}{!counts(m.text, g.kind) && <small> Lo que no se suma arriba se aplica a mano.</small>}</span>)}</span>}
    {t && (t.notes.length > 0 || t.damage) && <small className="gear-notes">{[t.damage && `Daño ${v ? damageOf(g, dances(v)) : t.damage}.`, ...t.notes].filter(Boolean).join(' ')}</small>}</>
}
const tags = (g: Gear) => [g.quality + (g.ups ? ` +${g.ups}` : ''), g.sub || typeOf(g)?.name || KIND[g.kind]]

export function GearBlock({ gear, set, stats, v, name, things }: { gear: Gear[]; set: (g: Gear[]) => void; stats: Row; v: Row; name: string; things?: Thing[] }) {
  const [edit, setEdit] = useState<Gear>(), [paste, setPaste] = useState(false), covers = useCovers()
  const notes = [...wornNotes(gear), ...gear.flatMap((g) => pieceNotes(g, things ?? []))], on = gear.filter((g) => g.on).length
  const put = (g: Gear) => set(gear.some((x) => x.id === g.id) ? gear.map((x) => (x.id === g.id ? seal(g) : x)) : [...gear, seal(g)])
  const toggle = (g: Gear) => { const next = wear(gear, g.id), off = gear.find((x) => x.on && x.id !== g.id && !next.find((y) => y.id === x.id)!.on); set(next); if (off) toast(`${g.name} sustituye a ${off.name}.`) }
  const copy = async (g: Gear) => { try { await navigator.clipboard.writeText(writeGear(g)); toast(`Ficha de ${g.name} copiada para Discord.`) } catch { toast('El navegador no dejó copiar la ficha.', true) } }
  return <Block title="Equipo" note={gear.length ? `${on} de ${gear.length} ${on === 1 ? 'puesta' : 'puestas'}` : undefined}>
    <div className="row"><button className="primary" onClick={() => setPaste(true)}>Pegar ficha de Discord</button>{KINDS.map((k) => <button key={k} onClick={() => setEdit(blankGear(k, TYPES.filter((t) => t.kind === k).length === 1 ? 'joyeria' : ''))}>{`Crear ${k === 'joyeria' ? 'joya' : k}`}</button>)}</div>
    {notes.length > 0 && <ul className="warnings">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
    {!gear.length ? <p className="muted">Armas, armaduras, escudos y joyas. Pega la ficha tal como está en Discord y se rellena sola.</p> : <ul className="forum">{[...gear].sort((a, b) => +b.on - +a.on || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind)).map((g) => { const r = g.type && g.stats?.length ? rollOf(g, stats, v.bonus, v.dice, gear) : ''; return <li key={g.id}><article className={g.on ? 'post worn' : 'post'}><Cover src={covers(photo(g))} /><strong className="post-title">{g.name}</strong><span className="tags">{tags(g).map((t) => <span key={t}>{t}</span>)}</span>{g.text && <span className="cut">{g.text}</span>}<About g={g} v={v} />{g.kind === 'joyeria' && <StatPick g={g} onChange={(stat) => put({ ...g, stat })} />}
      <div className="row post-acts"><button aria-pressed={g.on} aria-label={`${g.on ? 'Quitarse' : 'Ponerse'} ${g.name}`} onClick={() => toggle(g)}>{g.on ? 'Puesto' : 'Ponérselo'}</button>{g.on && r && <button className="die-btn" aria-label={`Tirar ${g.name}: ${r}`} onClick={() => void rollGear(g, stats, v, name, gear)}>{r}</button>}
        <button className="quiet" aria-label={`Editar ${g.name}`} onClick={() => setEdit(g)}>Editar</button><button className="quiet" aria-label={`Copiar la ficha de ${g.name}`} onClick={() => void copy(g)}>Copiar ficha</button><button className="quiet" aria-label={`Duplicar ${g.name}`} onClick={() => put({ ...g, id: crypto.randomUUID(), on: false })}>Duplicar</button><Confirm ask={`Sí, quitar ${g.name}`} onYes={() => { set(gear.filter((x) => x.id !== g.id)); void dropPhotos(g) }}>Quitar</Confirm></div></article></li> })}</ul>}
    {paste && <PasteGear things={things} onClose={() => setPaste(false)} onAdd={(l) => { set(l.reduce((a, g) => (g.on ? wear([...a, { ...seal(g), on: false }], g.id) : [...a, seal(g)]), gear)); setPaste(false); toast(l.length === 1 ? `${l[0].name} añadido a ${name}.` : `${l.length} piezas añadidas a ${name}.`) }} />}
    {edit && <GearForm key={edit.id} g={edit} fresh={!gear.some((x) => x.id === edit.id)} things={things} stats={stats} v={v} onClose={() => setEdit(undefined)} onSave={(g) => { put(g); setEdit(undefined) }} />}
  </Block>
}

function TypePick({ value, kind, onChange }: { value: string; kind?: Kind; onChange: (t: Type) => void }) {
  const list = TYPES.filter((t) => !kind || t.kind === kind), groups = [...new Set(list.map((t) => (t.kind === 'arma' ? t.stats[0] : KIND[t.kind])))]
  return <Field label="Tipo">{(id) => <select id={id} value={value} onChange={(e) => { const t = TYPES.find((x) => x.id === e.target.value); if (t) onChange(t) }}><option value="">Elige el tipo</option>{groups.map((g) => <optgroup key={g} label={g}>{list.filter((t) => (t.kind === 'arma' ? t.stats[0] : KIND[t.kind]) === g).map((t) => <option key={t.id} value={t.id}>{typeName(t)}{t.eg ? `: ${t.eg.toLowerCase()}` : ''}</option>)}</optgroup>)}</select>}</Field>
}
/** Cambiar el tipo mueve también el bono de calidad, salvo que se hubiera elegido a mano otra estadística. */
const retype = (g: Gear, t: Type): Gear => ({ ...g, second: undefined, kind: t.kind, type: t.id, stat: !g.stat || g.stat === typeOf(g)?.stats[0] ? t.stats[0] ?? '' : g.stat, ups: t.kind === 'joyeria' ? 0 : g.ups })

const StatPick = ({ g, onChange }: { g: Gear; onChange: (stat: string) => void }) => <Pick label={`El +${plusOf(g)} de su calidad suma a`} empty="Elige" value={g.stat} options={STATS.map((x) => [x, x])} onChange={onChange} />
const HalfPick = ({ g, onChange }: { g: Gear; onChange: (stat: string) => void }) => <Pick label="Segunda estadística, suma la mitad" empty="Ninguna" value={secondOf(g)} options={STATS.filter((x) => x !== typeOf(g)?.stats[0]).map((x) => [x, x])} onChange={onChange} />
const halfable = (g: Gear) => !!g.type && (g.kind === 'arma' || g.kind === 'armadura')
function PasteGear({ things, onClose, onAdd }: { things?: Thing[]; onClose: () => void; onAdd: (g: Gear[]) => void }) {
  const [text, setText] = useState(''), [types, setTypes] = useState<Record<string, string>>({}), [stats, setStats] = useState<Record<string, string>>({}), [seconds, setSeconds] = useState<Record<string, string>>({}), [worn, setWorn] = useState(true), covers = useCovers()
  // Cada ficha conserva su identificador aunque se vuelva a leer: la foto recién subida va con él.
  const ids = useRef<string[]>([]), read = useMemo(() => (things ? readGear(text, things).map((g, i) => ({ ...g, id: (ids.current[i] ??= g.id) })) : []), [text, things])
  const list = read.map((g) => { const t = TYPES.find((x) => x.id === types[g.id]); const y = t ? retype(g, t) : g, x = seconds[g.id] === undefined ? y : withSecond(y, seconds[g.id]); return stats[g.id] ? { ...x, stat: stats[g.id] } : x })
  const close = () => { onClose(); for (const g of list) if (covers(photo(g))) void dropPhotos(g) }
  const image = (e: ClipboardEvent) => { const f = [...e.clipboardData.files]; if (f.length && list.length) { e.preventDefault(); void upload(photo(list.at(-1)!), list.at(-1)!.name, f) } }
  return <Dialog title="Pegar ficha de Discord" onClose={close} wide><div onPaste={image}>
    <Text label="Ficha" rows={list.length ? 5 : 12} value={text} placeholder="Copia el mensaje entero y pégalo aquí. Puedes pegar varias fichas seguidas." onChange={setText} />
    {text.trim() && !things && <Load />}{text.trim() && things && !list.length && <p className="note" role="alert">No encuentro ninguna ficha. Debe tener al menos una línea «Nombre:» o «Tipo de Arma:».</p>}
    {list.length > 0 && <><ul className="forum">{list.map((g) => { const c = covers(photo(g)); return <li key={g.id}><article className="post"><Cover src={c} /><strong className="post-title">{g.name || 'Sin nombre'}</strong><span className="tags">{tags(g).map((t) => <span key={t}>{t}</span>)}</span>{g.text && <span className="cut">{g.text}</span>}<About g={g} />{pieceNotes(g, things!).map((n) => <span key={n} className="warn">{n}</span>)}{!read.find((x) => x.id === g.id)!.type && <TypePick value={g.type} onChange={(t) => setTypes({ ...types, [g.id]: t.id })} />}<StatPick g={g} onChange={(x) => setStats({ ...stats, [g.id]: x })} />{halfable(g) && <HalfPick g={g} onChange={(x) => setSeconds({ ...seconds, [g.id]: x })} />}</article>{!c && <CardPhoto of={photo(g)} name={g.name || 'la pieza'} />}</li> })}</ul>
      <p className="muted">También puedes pegar aquí la imagen de referencia.</p>
      <div className="dialog-foot row between"><label className="check"><input type="checkbox" checked={worn} onChange={(e) => setWorn(e.target.checked)} />Ponérselo al añadirlo</label><button className="primary" disabled={list.some((g) => !g.name)} onClick={() => onAdd(list.map((g) => ({ ...g, on: worn })))}>{list.length === 1 ? 'Añadir pieza' : `Añadir ${list.length} piezas`}</button></div></>}</div></Dialog>
}

function GearForm({ g, fresh, things = [], stats, v, onClose, onSave }: { g: Gear; fresh: boolean; things?: Thing[]; stats: Row; v: Row; onClose: () => void; onSave: (g: Gear) => void }) {
  const [d, setD] = useState(g), t = typeOf(d), can = mineralsFor(d, things), n = Math.max(slotsOf(d), d.minerals.length)
  const slot = (i: number, m: { name: string; text: string }) => { const a = Array.from({ length: Math.max(d.minerals.length, i + 1) }, (_, j) => d.minerals[j] ?? { name: '', text: '' }); a[i] = m; setD({ ...d, minerals: a }) }
  const close = () => { onClose(); if (fresh) void dropPhotos(d) }
  const image = (e: ClipboardEvent) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); void upload(photo(d), d.name || 'la pieza', f) } }
  // La tirada se adelanta como si la pieza ya estuviera puesta.
  const s = seal(d), was = g.on ? seal(g) : undefined
  const bonus = Object.fromEntries(STATS.map((k) => [k, v.bonus[k] - (was?.bonuses![k] ?? 0) + (s.bonuses![k] ?? 0)]))
  const dice = Object.fromEntries(STATS.map((k) => { const l = String(v.dice[k] ?? '').split('+').filter(Boolean); for (const x of was?.dice![k] ?? []) { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1) } return [k, [...l, ...(s.dice![k] ?? [])].join('+')] }))
  const roll = rollOf(d, stats, bonus, dice), notes = d.type ? pieceNotes(d, things) : []
  return <Dialog title={fresh ? `Crear ${KIND[d.kind].toLowerCase()}` : g.name} onClose={close} wide><div onPaste={image} className="gear-form">
    <div className="cols wide-left"><div>
      <div className="cols"><Text label="Nombre" value={d.name} onChange={(name) => setD({ ...d, name })} />{d.kind !== 'joyeria' && <TypePick value={d.type} kind={d.kind} onChange={(x) => setD(retype(d, x))} />}</div>
      <Field label="Calidad">{(id) => <div className="chips" role="group" id={id} aria-label="Calidad">{QUALITY.map((q, i) => <button key={q} type="button" aria-pressed={d.quality === q} onClick={() => setD({ ...d, quality: q })}>{q} +{i + 1}</button>)}</div>}</Field>
      <div className="cols"><Pick label="Suma a" empty="Elige" value={d.stat} options={STATS.map((x) => [x, x])} onChange={(stat) => setD({ ...d, stat })} />{halfable(d) && <HalfPick g={d} onChange={(x) => setD(withSecond(d, x))} />}{d.kind !== 'joyeria' && <Num label="Mejoras del yunque" min={0} value={d.ups} onChange={(x) => setD({ ...d, ups: Math.min(5, Math.max(0, x)) })} />}</div>
      <fieldset className="field"><legend>Minerales: {n} ranuras</legend>{Array.from({ length: n }, (_, i) => { const m = d.minerals[i], at = m ? can.findIndex((x) => x.name === m.name && x.text === m.text) : -1, own = !!m && at < 0; return <div key={i} className="gear-slot"><select aria-label={`Ranura ${i + 1}`} value={!m || (!m.name && !m.text && !own) ? '' : at >= 0 ? at : 'propio'} onChange={(e) => { const x = e.target.value; if (x === '') setD({ ...d, minerals: d.minerals.filter((_, j) => j !== i) }); else if (x === 'propio') slot(i, m ? { ...m } : { name: '', text: ' ' }); else slot(i, can[+x]) }}><option value="">Vacía</option>{can.map((x, j) => <option key={j} value={j} disabled={j !== at && d.minerals.some((y) => y.name === x.name)}>{x.name}: {x.text}</option>)}<option value="propio">Escribirlo a mano</option></select>
        {own && <div className="cols"><Text label={`Mineral ${i + 1}`} value={m.name} onChange={(name) => slot(i, { ...m, name })} /><Text label={`Efecto ${i + 1}`} placeholder="+1d5 a carisma" value={m.text.trimStart()} onChange={(x) => slot(i, { ...m, text: x })} /></div>}
        {m?.text.trim() && <small>{counts(m.text, d.kind) ? 'Se suma solo.' : 'Lo que depende de la situación se aplica a mano.'}</small>}</div> })}{!t && <p className="muted">Elige el tipo para ver los minerales que admite.</p>}</fieldset>
      <Text label="Descripción" rows={3} value={d.text} onChange={(x) => setD({ ...d, text: x })} />
      <details><summary>Más detalles</summary><Text label="Tipo tal como sale en la ficha" placeholder="Musical (Aerófono)" value={d.sub} onChange={(sub) => setD({ ...d, sub })} /><div className="cols"><Text label="Creado en" value={d.from} onChange={(from) => setD({ ...d, from })} /><Text label="Enlace" value={d.link} onChange={(link) => setD({ ...d, link })} /></div></details></div>
      <aside><div className="plate gear-out"><h3>{d.name || 'Vista previa'}</h3>{roll && <p className="gear-roll">{roll}</p>}<About g={d} v={v} />{t && <small>Forjarla cuesta {t.cost}, más los minerales.</small>}{notes.map((x) => <span key={x} className="warn">{x}</span>)}</div>
        <Photos of={photo(d)} name={d.name || 'la pieza'} /></aside></div>
    <div className="dialog-foot row between"><label className="check"><input type="checkbox" checked={d.on} onChange={(e) => setD({ ...d, on: e.target.checked })} />La lleva puesta</label><button className="primary" disabled={!d.name.trim() || !d.type} onClick={() => onSave(d)}>Guardar pieza</button></div></div></Dialog>
}

/** En la hoja: lo que lleva puesto, listo para tirar. */
export function Worn({ gear, stats, v, name, id }: { gear: Gear[]; stats: Row; v: Row; name: string; id: string }) {
  const on = gear.filter((g) => g.on)
  return <section><div className="row between"><h2>Equipo</h2><a href={`#/personajes/${id}/obtenido`}>Abrir</a></div>{!on.length ? <p className="muted">{gear.length ? 'No lleva nada puesto.' : 'Sin armas ni armadura todavía.'}</p> : <ul className="plain-list worn-list">{on.map((g) => { const r = g.stats?.length ? rollOf(g, stats, v.bonus, v.dice, gear) : ''; return <li key={g.id}><span><b>{g.name}</b> <small>{g.quality} +{plusOf(g)}{g.stat && ` ${g.stat}`}</small></span>{r && <button className="die-btn" aria-label={`Tirar ${g.name}: ${r}`} onClick={() => void rollGear(g, stats, v, name, gear)}>{r}</button>}</li> })}</ul>}</section>
}

/** En la hoja: lo que se tira de verdad, con la estadística, sus bonos y todo lo que lleva puesto. */
export function FinalDice({ draft, v, name }: { draft: Row; v: Row; name: string }) {
  const base = draft.stats_json as Record<string, number>, on = (draft.gear_json as Gear[]).filter((g) => g.on), items = (draft.items_json as Row[]).filter((i) => i.name && i.on)
  const roll = async (what: string, expression: string) => { const r = await act('roll', { expression, sheet_id: '', stats: {}, label: `${what} de ${name}` }); if (r) toast(`${what}: ${r.total} (${expression})`) }
  const from = (s: string) => [[v.sheet.race_json[s], 'raza'], [v.class_bonus[s], 'clases'], [v.gene_bonus[s], 'genética'], ...items.map((i) => [i.bonuses?.[s], i.name]), ...on.map((g) => [g.bonuses?.[s], g.name]), [draft.bonuses_json[s], 'otros']].filter(([n]) => n).map(([n, t]) => `${sign(n)} ${t}`)
    .concat((v.class_dice[s] as Row[]).map((d) => `+${d.text} ${d.from}`), on.flatMap((g) => (g.dice?.[s] ?? []).map((d) => `+${d} ${g.name}`)))
  const cell = (what: string, x: string, why: string) => { const [lo, hi] = range(x); return <li key={what}><h3>{what}</h3><button aria-label={`Tirar ${what}: ${x}`} onClick={() => void roll(what, x)}>{x}</button><b>{lo === hi ? `Siempre ${lo}` : `De ${lo} a ${hi}`}</b><small>{why}</small></li> }
  // Pasivas con dados o bonos que solo valen en ciertas situaciones: se recuerdan, no se suman.
  const auto = new Set(STATS.flatMap((s) => (v.class_dice[s] as Row[]).map((d) => d.from))), when = (v.owned as Row[]).filter((t) => t.kind !== 'bono' && (t.kind === 'pasiva' || !t.action) && /\dd\d|\dd\(|\+\s?\d/.test(t.body) && !(auto.has(t.class_name) && /en todas las tiradas|toda acción que|en tiradas de/i.test(t.body)))
  const shields = on.filter((g) => g.kind !== 'arma'), reduce = on.reduce((n, g) => n + (g.reduce ?? 0), 0)
  return <section className="final"><div className="row between"><h2>Dados finales</h2><span className="muted">Estadística, bonos, pasivas y todo lo que lleva puesto. Toca un dado para tirarlo.</span></div>
    <ul>{STATS.map((s) => cell(s, die(base[s], v.bonus[s], v.dice[s]), [from(s).join(', ') || 'Solo la base', s === 'Constitución' && `Vida ${v.hp}: ${v.hp_parts.points} × ${v.hp_parts.each}${v.hp_parts.gear ? ` ${sign(v.hp_parts.gear)} del equipo` : ''}`].filter(Boolean).join('. ')))}</ul>
    {on.length > 0 && <ul className="fight-dice">{on.filter((g) => g.kind === 'arma' && g.stats?.length).map((g) => <Fragment key={g.id}>{cell(`Atacar con ${g.name}`, rollOf(g, base, v.bonus, v.dice, on), `${[g.stats![0], ...halves(g, base).map(([s, x]) => `mitad de ${s} (${x})`)].join(' + ')}. Daño ${damageOf(g, dances(v))}${adds(g).filter((x) => x.endsWith('al atacar')).map((x) => `, ${x}`).join('')}`)}</Fragment>)}
      {cell('Defender', defenseOf(on, base, v.bonus, v.dice), [shields.map((g) => [g.name, ...halves(g, base).map(([s, x]) => `mitad de ${s} (${x})`)].join(' + ')).join(', ') || 'Sin armadura ni escudo', reduce && `Además resta ${reduce} al daño recibido`].filter(Boolean).join('. '))}</ul>}
    {when.length > 0 && <details><summary>Según la situación: {when.map((t) => t.name).join(', ')}</summary><ul className="plain-list">{when.map((t) => <li key={t.id}><b>{t.class_name}</b><p className="pre">{t.body}</p></li>)}</ul></details>}</section>
}
