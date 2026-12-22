import { useEffect, useState } from 'react'
import { act, type Row, save, toast, useData } from '../api'
import { classPhoto } from '../compartidas'
import { Block, Forum, type Post, Thread, useTop } from '../foro'
import { Confirm, Dialog, Load, Num, Page, Pick, STATS, Text } from '../ui'

const NAMES: Record<string, string> = { personaje: 'Personaje', desafio: 'Desafíos', combate: 'Combate', tipos_de_dano: 'Tipos de daño', stat_inicial: 'Estadística inicial', stat_maximo: 'Estadística máxima', maximo_incluye_bonos: 'El máximo incluye los bonos', puntos_por_nivel: 'Puntos por nivel', nivel_maximo: 'Nivel máximo', vida_por_constitucion: 'Vida por punto de Constitución', niveles_por_clase_principal: 'Niveles por clase principal', experiencia: 'Experiencia por nivel', dado: 'Dado de desafío', puntos_por_modificador: 'Puntos por cada +1', limite_metros: 'Metros a cada lado', critico_fraccion: 'Fracción del dado para crítico', critico_bono_pct: 'Daño extra del crítico (%)', rangos: 'Alcances en metros', larga_distancia: 'Larga distancia', ataque_con_constitucion: 'Se puede atacar con Constitución', cd: 'Recargas en turnos', esquive: 'Resultados del esquive', escapar: 'Dificultad de escapar por metros', caido: 'Personaje caído', fraccion_cura: 'Cura necesaria: 1 de cada', sobrearmadura_contundente_pct: 'Daño contundente a sobrearmadura (%)', dano_pct: 'Daño recibido (%)' }
const label = (k: string) => { const t = NAMES[k] ?? k.replace(/_/g, ' '); return t[0].toUpperCase() + t.slice(1) }

function Node({ k, v, set }: { k: string; v: unknown; set: (v: unknown) => void }) {
  if (typeof v === 'number') return <div className="field inline"><label>{label(k)}<input type="number" step="any" value={v} onChange={(e) => { if (Number.isFinite(e.target.valueAsNumber)) set(e.target.valueAsNumber) }} /></label></div>
  if (typeof v === 'boolean') return <label className="check"><input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} />{label(k)}</label>
  if (typeof v === 'string') return <Text label={label(k)} value={v} onChange={set} />
  if (Array.isArray(v)) return v.every((x) => typeof x === 'number') ? <NumList k={k} v={v as number[]} set={set} /> : v.every((x) => typeof x === 'string') ? <Text label={label(k)} value={v.join(', ')} onChange={(x) => set(x.split(',').map((y) => y.trim()))} />
    : <fieldset><legend>{label(k)}</legend>{v.map((x, i) => <div className="row" key={i}>{Object.entries(x as object).map(([kk, vv]) => <Node key={kk} k={kk} v={vv} set={(n) => set(v.map((o, j) => j === i ? { ...(o as object), [kk]: n } : o))} />)}</div>)}</fieldset>
  if (v && typeof v === 'object') return <fieldset><legend>{label(k)}</legend>{Object.entries(v).map(([kk, vv]) => <Node key={kk} k={kk} v={vv} set={(n) => set({ ...v, [kk]: n })} />)}</fieldset>
  return null
}
function NumList({ k, v, set }: { k: string; v: number[]; set: (v: number[]) => void }) {
  const [t, setT] = useState(v.join(', '))
  useEffect(() => setT(v.join(', ')), [v.join()])
  return <Text label={label(k)} value={t} onChange={(x) => { setT(x); const n = x.split(',').map((y) => Number(y.trim())); if (x.trim() && n.every(Number.isFinite) && !x.trim().endsWith(',')) set(n) }} />
}

export function Rules() {
  const { data } = useData('rules.get')
  const [d, setD] = useState<Row>()
  const [tab, setTab] = useState('personaje')
  const [json, setJson] = useState<string>()
  useEffect(() => { if (data) setD(structuredClone(data.definition_json)) }, [data])
  if (!data || !d) return <div className="page"><Load /></div>
  const dirty = JSON.stringify(d) !== JSON.stringify(data.definition_json), custom = JSON.stringify(data.definition_json) !== JSON.stringify(data.original_json)
  const store = (x: Row) => act('rules.save', { definition: x }, 'Reglas guardadas. Se aplican desde ahora.')
  return <Page title="Reglas de Arkenadia" intro="Los valores salen de tus documentos. Cámbialos y afectarán a fichas, combates y simulaciones." actions={<>{custom && <Confirm ask="Volver a los valores originales" onYes={() => void store(data.original_json)}>Restaurar originales</Confirm>}<button className="quiet" onClick={() => setJson(JSON.stringify(d, null, 2))}>Editar como texto</button><button className="primary" disabled={!dirty} onClick={() => void store(d)}>Guardar reglas</button></>}>
    <div className="tabs" role="tablist">{['personaje', 'desafio', 'combate', 'tipos_de_dano'].map((k) => <button role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{label(k)}</button>)}</div>
    <div className="rules">{Object.entries(d[tab] as Row).map(([k, v]) => <Node key={k} k={k} v={v} set={(n) => setD({ ...d, [tab]: { ...d[tab], [k]: n } })} />)}</div>
    {tab === 'tipos_de_dano' && <p className="muted">Para crear un tipo de daño nuevo usa «Editar como texto» y copia uno parecido.</p>}
    {json !== undefined && <Dialog title="Reglas como texto" onClose={() => setJson(undefined)} wide><textarea className="code" rows={24} aria-label="Reglas en JSON" value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} /><button className="primary" onClick={async () => { let x: Row; try { x = JSON.parse(json) } catch { toast('El texto no es JSON válido. Revisa comas y comillas.', true); return } if (await act('rules.save', { definition: x }, 'Reglas guardadas.') !== undefined) setJson(undefined) }}>Guardar reglas</button></Dialog>}
  </Page>
}

export function Classes({ id }: { id?: string }) {
  const classes = useData<Row[]>('list', { table: 'classes' }).data, tiers = useData<Row[]>('list', { table: 'class_tiers', order: 'tier' }).data
  const [edit, setEdit] = useState<Row>()
  useTop(id)
  if (!classes || !tiers) return <div className="page"><Load /></div>
  const c = classes.find((x) => x.id === id) ?? classes.find((x) => x.id === tiers.find((t) => t.id === id)?.class_id)
  const parent = (x: Row) => classes.find((b) => b.base && b.stats_json[0] === x.stats_json[0])
  if (!c) {
    const group = (x: Row) => x.base ? 'Clases principales' : `Subclases de ${parent(x)?.name}`
    const groups = ['Clases principales', ...classes.filter((x) => x.base).map((x) => `Subclases de ${x.name}`)]
    const count = (x: Row) => tiers.filter((t) => t.class_id === x.id && t.tier).length, pas = (x: Row) => tiers.find((t) => t.class_id === x.id && !t.tier)
    return <Page title="Clases" intro="Las clases principales se toman en los niveles 0, 5, 10, 15 y 20. Cada subclase pide tener antes su clase principal."><Forum groups={groups} filters={[{ name: 'Clase principal', all: 'Todas', values: groups }, { name: 'Estadística', all: 'Cualquier estadística', values: STATS }]} none="Ninguna clase coincide"
      posts={classes.map((x): Post => ({ key: x.id, href: `#/clases/${x.id}`, ...classPhoto(x), title: x.name, text: x.description || pas(x)?.body, group: group(x), tags: [group(x), ...new Set<string>(x.stats_json)], foot: pas(x) ? `Pasiva: ${pas(x)!.name}` : '', count: `${count(x)} tiers` }))} /></Page>
  }
  const put = async () => { const { id: i, name, body, action, cooldown, requirements_json, bonuses_json } = edit!; if (await save('class_tiers', { id: i, name, body, action, cooldown, requirements_json, bonuses_json }, `Editar ${name}`, 'Tier guardado.')) setEdit(undefined) }
  return <><Thread {...classPhoto(c)} back={['clases', 'Clases']} title={c.name} lead={c.stats_json.join(' y ')} tags={[c.base ? 'Clase principal' : `Subclase de ${parent(c)?.name}`]}>{c.description && <Block title="Descripción"><p className="pre">{c.description}</p></Block>}
      {tiers.filter((t) => t.class_id === c.id).map((t) => <div key={t.id} className={t.id === id ? 'hit' : ''}><Block id={t.id} title={t.name} note={t.tier ? `Tier ${t.tier}` : 'Pasiva'}><div className="row between"><small>{[Object.entries(t.requirements_json).map(([s, n]) => `${n} ${s}`).join(' y '), t.action && `Acción ${t.action.toLowerCase()}`, t.cooldown && `Recarga: ${t.cooldown} turnos`].filter(Boolean).join('. ') || 'Sin requisitos'}</small><button className="quiet" onClick={() => setEdit(structuredClone(t))}>Editar</button></div><p className="pre">{t.body}</p></Block></div>)}</Thread>
    {edit && <Dialog title={`${c.name}: ${edit.name}`} onClose={() => setEdit(undefined)}><Text label="Nombre" value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} /><Text label="Texto de la habilidad" rows={8} value={edit.body} onChange={(v) => setEdit({ ...edit, body: v })} /><div className="cols"><Pick label="Acción" empty="Ninguna" value={edit.action} options={['Regular', 'Menor', 'Defensiva'].map((x) => [x, x])} onChange={(v) => setEdit({ ...edit, action: v })} /><Num label="Recarga (0 si no tiene)" min={0} value={edit.cooldown ?? 0} onChange={(v) => setEdit({ ...edit, cooldown: v || null })} />
      {c.stats_json.filter((s: string, i: number, a: string[]) => a.indexOf(s) === i).flatMap((s: string) => [<Num key={'r' + s} label={`Requisito de ${s}`} min={0} value={edit.requirements_json[s] ?? 0} onChange={(v) => setEdit({ ...edit, requirements_json: { ...edit.requirements_json, [s]: v } })} />, <Num key={'b' + s} label={`Bono de ${s}`} value={edit.bonuses_json[s] ?? 0} onChange={(v) => setEdit({ ...edit, bonuses_json: { ...edit.bonuses_json, [s]: v } })} />])}</div>
      <div className="row"><button className="primary" onClick={() => void put()}>Guardar tier</button>{Object.keys(edit.original_json).length > 0 && <button className="quiet" onClick={() => setEdit({ ...edit, ...edit.original_json, id: edit.id })}>Volver al texto original</button>}</div></Dialog>}</>
}
