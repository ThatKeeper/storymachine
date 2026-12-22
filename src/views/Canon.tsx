import { useEffect, useMemo, useState } from 'react'
import { act, remove, type Row, save, toast, useData } from '../api'
import { docPhoto } from '../compartidas'
import { Block, Forum, jump, type Post, Thread, Toc } from '../foro'
import { Confirm, DayPick, dayText, Dialog, Empty, KINDS, Load, opts, Page, Pick, Prose, Status, STATUS, Text, useCalendar, useEntities } from '../ui'

const canonOpts: [string, string][] = [['borrador', 'Borrador'], ['canon', 'Canon'], ['rumor', 'Rumor'], ['descartado', 'Descartado']]

/** Enlace al párrafo del documento del que salió un dato. */
export function Source({ id }: { id?: string | null }) {
  const [open, set] = useState(false)
  const { data } = useData(id && open ? 'get' : null, { table: 'sections', id })
  if (!id) return null
  return <><button className="link" onClick={() => set(true)}>Ver origen</button>{open && <Dialog title={data?.heading ?? 'Origen'} onClose={() => set(false)} wide>{data ? <><Prose>{data.body || 'Esta sección solo tiene título.'}</Prose><a href={`#/documentos/${data.document_id}/${data.id}`} onClick={() => set(false)}>Abrir el documento</a></> : <Load />}</Dialog>}</>
}

export function Inbox() {
  const { data, error } = useData<Row[]>('list', { table: 'proposals', where: { state: 'pendiente' } })
  const [kind, setKind] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [edit, setEdit] = useState<Row>()
  const label = (p: Row) => p.kind === 'entidad' ? KINDS[p.payload_json.kind] : p.kind === 'evento' ? 'Suceso' : 'Hecho'
  const rows = (data ?? []).filter((p) => !kind || label(p) === kind)
  const kinds = [...new Set((data ?? []).map(label))]
  const ids = rows.filter((p) => sel.has(p.id)).map((p) => p.id)
  const accept = async (i: string[], status: string, payload?: Row) => { if (await act('proposal.accept', { ids: i, status, payload }, i.length === 1 ? 'Añadido al mundo.' : `${i.length} añadidos al mundo.`)) { setSel(new Set()); setEdit(undefined) } }
  const reject = async (i: string[]) => { await act('proposal.reject', { ids: i }, 'Descartado. Puedes deshacerlo con Ctrl+Z.'); setSel(new Set()) }
  if (!data) return <div className="page"><Load error={error} /></div>
  return <Page title="Bandeja de revisión" intro="Lo que la aplicación encontró en tu lore. Nada forma parte del mundo hasta que lo aceptes.">
    {!data.length ? <Empty title="Todo revisado">Cuando importes documentos o Claude proponga algo, aparecerá aquí.</Empty> : <>
      <div className="toolbar"><div className="chips" role="group" aria-label="Filtrar por tipo"><button aria-pressed={!kind} onClick={() => setKind('')}>Todo {data.length}</button>{kinds.map((k) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{k} {data.filter((p) => label(p) === k).length}</button>)}</div>
        <div className="row"><label className="check"><input type="checkbox" checked={rows.length > 0 && ids.length === rows.length} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} />Seleccionar todo</label>
          <button disabled={!ids.length} onClick={() => void accept(ids, 'borrador')}>Aceptar como borrador</button><button disabled={!ids.length} onClick={() => void accept(ids, 'canon')}>Aceptar como canon</button><button className="quiet" disabled={!ids.length} onClick={() => void reject(ids)}>Descartar</button></div></div>
      <ul className="cards">{rows.map((p) => <li key={p.id} className="edge propuesta">
        <input type="checkbox" aria-label={`Seleccionar ${p.title}`} checked={sel.has(p.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(p.id); else n.delete(p.id); setSel(n) }} />
        <div className="grow"><h3>{p.title} <small>{label(p)}{p.origin === 'ia' ? ', propuesto por Claude' : ''}</small></h3><p>{p.payload_json.summary ?? p.payload_json.description ?? p.payload_json.statement}</p>
          <div className="row"><button onClick={() => void accept([p.id], 'borrador')}>Borrador</button><button onClick={() => void accept([p.id], 'canon')}>Canon</button><button className="quiet" onClick={() => setEdit(structuredClone(p))}>Corregir antes</button><button className="quiet" onClick={() => void reject([p.id])}>Descartar</button><Source id={p.section_id} /></div></div></li>)}</ul></>}
    {edit && <Dialog title="Corregir la propuesta" onClose={() => setEdit(undefined)}>
      {Object.entries(edit.payload_json as Record<string, unknown>).filter(([k, v]) => typeof v === 'string' && k !== 'kind').map(([k, v]) => <Text key={k} label={({ name: 'Nombre', summary: 'Resumen', title: 'Título', description: 'Descripción', date_label: 'Fecha', statement: 'Hecho' } as Record<string, string>)[k] ?? k} value={v as string} rows={['summary', 'description', 'statement'].includes(k) ? 5 : undefined} onChange={(x) => setEdit({ ...edit, payload_json: { ...edit.payload_json, [k]: x } })} />)}
      {edit.kind === 'entidad' && <Pick label="Tipo" value={edit.payload_json.kind} options={Object.entries(KINDS)} onChange={(x) => setEdit({ ...edit, payload_json: { ...edit.payload_json, kind: x } })} />}
      <div className="row"><button className="primary" onClick={() => void accept([edit.id], 'borrador', edit.payload_json)}>Aceptar como borrador</button><button onClick={() => void accept([edit.id], 'canon', edit.payload_json)}>Aceptar como canon</button></div></Dialog>}
  </Page>
}

export function Contradictions() {
  const { data, error } = useData<Row[]>('list', { table: 'contradictions' })
  const [text, setText] = useState<Record<string, string>>({})
  if (!data) return <div className="page"><Load error={error} /></div>
  const set = (c: Row, state: string) => save('contradictions', { id: c.id, state, resolution: text[c.id] ?? c.resolution }, `Contradicción: ${c.title}`)
  const open = data.filter((c) => c.state === 'pendiente').length
  return <Page title="Contradicciones" intro={`El lore se conserva tal como está, con sus conflictos. ${open} de ${data.length} siguen abiertas.`} actions={<button onClick={() => void save('contradictions', { title: 'Contradicción nueva', ordinal: data.length + 1 }, 'Añadir contradicción')}>Añadir una</button>}>
    <ol className="cards">{data.map((c) => <li key={c.id} className={`edge ${c.state}`}><div className="grow"><h3>{c.title} <small>{{ pendiente: 'Abierta', intencionada: 'Intencionada', resuelta: 'Resuelta' }[c.state as string]}</small></h3><p>{c.detail}</p>
      <Text label="Tu decisión o nota" rows={2} value={text[c.id] ?? c.resolution} placeholder="Qué versión manda, o por qué debe seguir en conflicto" onChange={(v) => setText({ ...text, [c.id]: v })} />
      <div className="row">{c.state !== 'resuelta' && <button onClick={() => void set(c, 'resuelta')}>Marcar resuelta</button>}{c.state !== 'intencionada' && <button onClick={() => void set(c, 'intencionada')}>Es intencionada</button>}{c.state !== 'pendiente' && <button onClick={() => void set(c, 'pendiente')}>Reabrir</button>}{text[c.id] !== undefined && text[c.id] !== c.resolution && <button onClick={() => void set(c, c.state)}>Guardar nota</button>}<Source id={c.section_id} /></div></div></li>)}</ol>
  </Page>
}

const ROLES: [string, string][] = [['presente', 'Presente'], ['protagonista', 'Protagonista'], ['causa', 'Lo causa'], ['muere', 'Muere']]
export function Timeline() {
  const cal = useCalendar()
  const branches = useData<Row[]>('list', { table: 'branches' }).data ?? []
  const [branch, setBranch] = useState('principal')
  const { data, error } = useData<Row[]>('timeline', { branch })
  const [edit, setEdit] = useState<Row>()
  const [nb, setNb] = useState<Row>()
  if (!data) return <div className="page"><Load error={error} /></div>
  const b = branches.find((x) => x.id === branch)
  const shown = data.filter((e) => e.status !== 'descartado')
  return <Page title="Cronología" intro="Los sucesos sin fecha van primero, en su orden aproximado." actions={<><Pick label="Línea temporal" value={branch} options={opts(branches)} onChange={setBranch} /><button onClick={() => setNb({ name: '', parent_id: branch, diverge_day: null })}>Crear alternativa</button><button className="primary" onClick={() => setEdit({ title: '', description: '', day: null, branch_id: branch, status: 'borrador', location_id: null })}>Añadir suceso</button></>}>
    {branch !== 'principal' && b && <p className="note">«{b.name}» se separa de la línea anterior {b.diverge_day == null ? 'sin fecha de corte' : `después del ${dayText(cal, b.diverge_day)}`}. Lo que añadas aquí no afecta a las demás. <Confirm ask="Borrar esta línea y su contenido" onYes={() => { setBranch('principal'); void remove('branches', b.id, `Borrar línea ${b.name}`) }}>Borrar línea</Confirm></p>}
    {!shown.length ? <Empty title="Sin sucesos todavía">Acepta los del lore en la <a href="#/bandeja">bandeja de revisión</a> o añade el primero.</Empty>
      : <ol className="timeline">{shown.map((e) => <li key={e.id} className={`edge ${e.status}`}><button onClick={() => setEdit(e)}><time>{e.day == null ? (e.date_label || 'Sin fecha') : dayText(cal, e.day)}</time><strong>{e.title}</strong><Status s={e.status} />{(e.people || e.location) && <small>{[e.location, e.people].filter(Boolean).join('. ')}</small>}{e.description && e.description !== e.title && <span>{e.description}</span>}</button></li>)}</ol>}
    {edit && <EventEdit key={edit.id ?? 'n'} row={edit} onClose={() => setEdit(undefined)} />}
    {nb && <Dialog title="Línea temporal alternativa" onClose={() => setNb(undefined)}><p>Parte de «{b?.name}» y se separa en la fecha que elijas.</p><Text label="Nombre" value={nb.name} placeholder="¿Y si Talah hubiera sobrevivido?" onChange={(v) => setNb({ ...nb, name: v })} /><DayPick label="Se separa después de" value={nb.diverge_day} onChange={(d) => setNb({ ...nb, diverge_day: d })} />
      <button className="primary" onClick={async () => { const r = await save('branches', nb, 'Crear línea temporal'); if (r) { setBranch(r.id); setNb(undefined) } }}>Crear línea</button></Dialog>}
  </Page>
}
function EventEdit({ row, onClose }: { row: Row; onClose: () => void }) {
  const [e, set] = useState<Row>(row)
  const all = useEntities()
  const parts = useData<Row[]>(e.id ? 'list' : null, { table: 'event_participants', where: { event_id: e.id } }).data ?? []
  const [who, setWho] = useState('')
  const store = async () => { const r = await save('events', { id: e.id, title: e.title, description: e.description, day: e.day, branch_id: e.branch_id, status: e.status, location_id: e.location_id || null }, `Suceso: ${e.title}`, 'Suceso guardado.'); if (r) set(r) }
  return <Dialog title={e.id ? 'Suceso' : 'Suceso nuevo'} onClose={onClose}>
    <Text label="Título" value={e.title} onChange={(v) => set({ ...e, title: v })} /><Text label="Qué ocurrió" rows={4} value={e.description} onChange={(v) => set({ ...e, description: v })} />
    <DayPick label="Fecha" value={e.day} onChange={(d) => set({ ...e, day: d })} />
    <div className="cols"><Pick label="Lugar" empty="Sin lugar" value={e.location_id ?? ''} options={opts(all.filter((x) => x.kind === 'lugar'))} onChange={(v) => set({ ...e, location_id: v })} /><Pick label="Estado" value={e.status} options={canonOpts} onChange={(v) => set({ ...e, status: v })} /></div>
    <div className="row"><button className="primary" onClick={() => void store()}>Guardar suceso</button>{e.id && <Confirm ask="Borrar suceso" onYes={() => { void remove('events', e.id, `Borrar ${e.title}`); onClose() }}>Borrar</Confirm>}<Source id={e.section_id} /></div>
    {e.id && <><h3>Quién estuvo allí</h3><p className="muted">Quien participa conoce los hechos ligados a este suceso.</p>
      {parts.map((p) => <div className="line" key={p.id}>{all.find((x) => x.id === p.entity_id)?.name}<span className="row"><select aria-label="Papel" value={p.role} onChange={(x) => void save('event_participants', { id: p.id, role: x.target.value }, 'Cambiar papel')}>{ROLES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select><button className="quiet" onClick={() => void remove('event_participants', p.id, 'Quitar participante')}>Quitar</button></span></div>)}
      <div className="row end"><Pick label="Añadir" empty="Elige a alguien" value={who} options={opts(all.filter((x) => ['personaje', 'deidad', 'faccion', 'pueblo'].includes(x.kind) && !parts.some((p) => p.entity_id === x.id)))} onChange={setWho} /><button disabled={!who} onClick={() => { void save('event_participants', { event_id: e.id, entity_id: who }, 'Añadir participante'); setWho('') }}>Añadir</button></div></>}
  </Dialog>
}

export function Documents({ id, sub }: { id?: string; sub?: string }) {
  const { data, error } = useData<Row[]>('documents')
  const doc = data?.find((d) => d.id === id)
  const secs = useData<Row[]>(doc ? 'list' : null, { table: 'sections', where: { document_id: id } }).data
  const [raw, setRaw] = useState(false)
  const full = useData(raw && doc ? 'get' : null, { table: 'documents', id }).data
  useEffect(() => { if (secs && sub) jump(`s-${sub}`) }, [secs, sub])
  const folder = (d: Row) => d.path.split('/').slice(0, -1).join(', ') || 'Otros'
  // Cada título principal abre un bloque; los menores se leen dentro de él.
  const blocks = useMemo(() => { const out: Row[][] = []; for (const s of secs ?? []) if (s.level <= 2 || !out.length) out.push([s]); else out.at(-1)!.push(s); return out }, [secs])
  const files = async (l: FileList | null) => {
    if (!l) return
    const fs = await Promise.all([...l].filter((f) => /\.(md|txt)$/i.test(f.name)).map(async (f) => ({ path: f.webkitRelativePath || f.name, content: await f.text() })))
    if (!fs.length) return
    const r = await act<Row[]>('import', { files: fs })
    if (r) { const n = (s: string) => r.filter((x) => x.state === s).length; toast(`${n('nuevo')} nuevos, ${n('actualizado')} actualizados, ${n('igual')} sin cambios.`) }
  }
  if (!data) return <div className="page"><Load error={error} /></div>
  if (doc) return <Thread {...docPhoto(doc)} back={['documentos', 'Documentos']} title={doc.title} tags={[folder(doc)]} side={blocks.length > 1 && <Block title="Bloques" note={`${blocks.length}`}><Toc items={blocks.map(([s]): [string, string] => [`s-${s.id}`, s.heading])} /></Block>}>
    <div className="row end doc-acts"><Pick label="Uso" value={doc.status} options={['borrador', 'canon', 'referencia', 'obsoleto'].map((s) => [s, STATUS[s]])} onChange={(v) => void save('documents', { id: doc.id, status: v }, `Uso de ${doc.title}`)} />
        <label className="check"><input type="checkbox" checked={!!doc.private} onChange={(e) => void save('documents', { id: doc.id, private: e.target.checked ? 1 : 0 }, `Privacidad de ${doc.title}`)} />Privado: no enviar a Claude</label><button className="quiet" onClick={() => setRaw(!raw)}>{raw ? 'Vista limpia' : 'Texto original'}</button></div>
    {raw ? <pre>{full?.content}</pre> : blocks.map(([s, ...rest]) => <Block key={s.id} id={`s-${s.id}`} title={s.heading}><div className={s.id === sub ? 'hit' : ''}>{s.body && <Prose>{s.body}</Prose>}</div>{rest.map((x) => <section key={x.id} id={`s-${x.id}`} className={x.id === sub ? 'hit' : ''}><h3>{x.heading}</h3>{x.body && <Prose>{x.body}</Prose>}</section>)}</Block>)}</Thread>
  const groups = [...new Set(data.map(folder))]
  return <Page title="Documentos" intro="Copias de tus archivos. Los originales no se modifican." actions={<><label className="button">Importar archivos<input className="hidden" type="file" multiple accept=".md,.txt" onChange={(e) => { void files(e.target.files); e.target.value = '' }} /></label><label className="button">Importar carpeta<input className="hidden" type="file" multiple {...{ webkitdirectory: '' }} onChange={(e) => { void files(e.target.files); e.target.value = '' }} /></label></>}>
    <Forum groups={groups} filters={[{ name: 'Carpeta', all: `Todos ${data.length}`, values: groups }]} none="Ningún documento coincide" posts={data.map((d): Post => ({ key: d.id, href: `#/documentos/${d.id}`, ...docPhoto(d), title: d.title, group: folder(d), tags: [folder(d)], foot: STATUS[d.status], count: d.private ? 'Privado' : undefined }))} />
  </Page>
}

const SOON: [string, string, string][] = [
  ['Hechizos', 'Próximamente', 'Esperando la lista y sus ramas. El dado extra de un hechizo ya puede sumarse al atacar.'], ['Maldiciones', 'Próximamente', 'Esperando tu material. En combate ya puedes marcar a alguien como maldito.'],
  ['Reliquias', 'Próximamente', 'Esperando tu material.'], ['Pactos', 'Sin definir', 'El sistema aún no está decidido.'], ['Descanso largo', 'Sin definir', 'El sistema aún no está decidido.'], ['Alquimia', 'Sin implementar', 'El proyecto sigue abierto. Su índice está en Documentos.'],
]
export const Soon = () => <Page title="Próximamente" intro="Partes de Arkenadia con su sitio reservado."><ul className="soon">{SOON.map(([n, s, t]) => <li key={n}><h2>{n}</h2><strong>{s}</strong><p>{t}</p></li>)}</ul></Page>
