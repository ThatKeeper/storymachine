import { useEffect, useRef, useState } from 'react'
import { act, call, remove, type Row, save, toast, useData, useDraft } from '../api'
import { WEB } from '../web'
import { Confirm, DayPick, Dialog, Empty, go, Load, opts, Page, Pick, Saved, Text, useEntities } from '../ui'
import { newStory } from './Home'

export function Writing({ id }: { id?: string }) {
  const stories = useData<Row[]>('list', { table: 'stories' }), chapters = useData<Row[]>('list', { table: 'chapters' }).data ?? [], scenes = useData<Row[]>('list', { table: 'scenes' }).data
  const [focus, setFocus] = useState(false)
  if (!stories.data || !scenes) return <div className="page"><Load error={stories.error} /></div>
  if (!stories.data.length) return <Page title="Escritura"><Empty title="Aún no hay historias"><button className="primary" onClick={() => void newStory()}>Escribir la primera escena</button></Empty></Page>
  const scene = scenes.find((s) => s.id === id)
  const addScene = async (c: Row) => { const n = scenes.filter((s) => s.chapter_id === c.id).length; const r = await save('scenes', { chapter_id: c.id, title: `Escena ${n + 1}`, ordinal: n }, 'Crear escena'); if (r) go(`escritura/${r.id}`) }
  return <div className={focus ? 'writing focus' : 'writing'}>
    <div className="outline"><div className="row between"><h1>Historias</h1><button className="quiet" onClick={() => void newStory()}>Nueva</button></div>
      {stories.data.map((s) => <section key={s.id}><Name table="stories" row={s} what="historia" />
        {chapters.filter((c) => c.story_id === s.id).map((c) => <div key={c.id} className="chapter"><Name table="chapters" row={c} what="capítulo" />{scenes.filter((x) => x.chapter_id === c.id).map((x) => <a key={x.id} className="line" aria-current={x.id === id ? 'true' : undefined} href={`#/escritura/${x.id}`}>{x.title}</a>)}<button className="quiet" onClick={() => void addScene(c)}>Añadir escena</button></div>)}
        <button className="quiet" onClick={() => void save('chapters', { story_id: s.id, title: `Capítulo ${chapters.filter((c) => c.story_id === s.id).length + 1}`, ordinal: chapters.filter((c) => c.story_id === s.id).length }, 'Crear capítulo')}>Añadir capítulo</button></section>)}</div>
    {scene ? <Scene key={scene.id} row={scene} focus={focus} setFocus={setFocus} /> : <Empty title="Elige una escena" />}
  </div>
}
function Name({ table, row, what }: { table: string; row: Row; what: string }) {
  const [on, set] = useState(false)
  const { draft, set: put, flush } = useDraft(table, row, `Renombrar ${what}`)
  return on ? <div className="row tight"><input autoFocus aria-label={`Nombre de ${what}`} value={draft.title} onChange={(e) => put({ title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { void flush(); set(false) } }} /><button onClick={() => { void flush(); set(false) }}>Listo</button><Confirm ask={`Borrar ${what} con todo`} onYes={() => { void remove(table, row.id, `Borrar ${what} ${row.title}`) }}>Borrar</Confirm></div>
    : <button className={`name ${table}`} title={`Renombrar o borrar ${what}`} onClick={() => set(true)}>{draft.title}</button>
}

function Scene({ row, focus, setFocus }: { row: Row; focus: boolean; setFocus: (b: boolean) => void }) {
  const { draft, set, state, flush } = useDraft('scenes', row, `Escribir «${row.title}»`)
  const all = useEntities()
  const cast = useData<Row[]>('list', { table: 'scene_cast', where: { scene_id: row.id } }).data ?? []
  const uses = useData<Row[]>('list', { table: 'scene_facts', where: { scene_id: row.id } }).data ?? []
  const facts = useData<Row[]>('list', { table: 'facts' }).data ?? []
  const branches = useData<Row[]>('list', { table: 'branches' }).data ?? []
  const issues = useData<Row[]>('scene.check', { id: row.id }).data
  const [use, setUse] = useState({ entity_id: '', fact_id: '' })
  const [ai, setAi] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { const a = area.current; if (a) { const y = a.closest('main')?.scrollTop; a.style.height = 'auto'; a.style.height = `${a.scrollHeight}px`; if (y != null) a.closest('main')!.scrollTop = y } }, [draft.content, focus])
  const words = draft.content.trim() ? draft.content.trim().split(/\s+/).length : 0
  const name = (i: string) => all.find((x) => x.id === i)?.name ?? '?'
  const people = all.filter((x) => ['personaje', 'deidad'].includes(x.kind))
  const toDiscord = async () => { await flush(); const p = await act('discord.save', { title: draft.title, content: draft.content, scene_id: row.id, ai_assisted: draft.ai_assisted }); if (p) go(`discord/${p.id}`) }
  return <>
    <article className="sheet"><div className="row between"><span className="muted">{words} palabras, {draft.content.length} caracteres{draft.ai_assisted ? ', con ayuda de Claude' : ''}</span><span className="row"><Saved s={state} /><button className="quiet" onClick={() => setFocus(!focus)}>{focus ? 'Mostrar paneles' : 'Solo el texto'}</button></span></div>
      <input className="scene-title" aria-label="Título de la escena" value={draft.title} onChange={(e) => set({ title: e.target.value })} />
      <textarea ref={area} className="editor" aria-label="Texto de la escena" placeholder="Escribe aquí" value={draft.content} onChange={(e) => set({ content: e.target.value })} spellCheck lang="es" /></article>
    <aside className="context">
      <section><h2>Continuidad</h2>{!issues ? <Load /> : !issues.length ? <p className="good">Sin avisos.</p> : <ul className="issues">{issues.map((i, n) => <li key={n} className={i.severity}>{i.text}</li>)}</ul>}</section>
      <section><h2>Cuándo y dónde</h2><DayPick label="Fecha" value={draft.day} onChange={(d) => set({ day: d })} /><Pick label="Lugar" empty="Sin lugar" value={draft.location_id ?? ''} options={opts(all.filter((x) => x.kind === 'lugar'))} onChange={(v) => set({ location_id: v || null })} />{branches.length > 1 && <Pick label="Línea temporal" value={draft.branch_id} options={opts(branches)} onChange={(v) => set({ branch_id: v })} />}</section>
      <section><h2>Reparto</h2>{cast.map((c) => <div className="line" key={c.id}><a href={`#/mundo/${c.entity_id}`}>{name(c.entity_id)}</a><button className="quiet" onClick={() => void remove('scene_cast', c.id, 'Quitar del reparto')}>Quitar</button></div>)}
        <Pick label="Añadir al reparto" empty="Elige un personaje" value="" options={opts(people.filter((x) => !cast.some((c) => c.entity_id === x.id)))} onChange={(v) => { if (v) void save('scene_cast', { scene_id: row.id, entity_id: v }, 'Añadir al reparto') }} /></section>
      <section><h2>Información que usan</h2><p className="muted">Señala qué menciona cada personaje y la aplicación comprueba si puede saberlo.</p>{uses.map((u) => <div className="line" key={u.id}><span><b>{name(u.entity_id)}</b> usa «{facts.find((f) => f.id === u.fact_id)?.statement}»</span><button className="quiet" onClick={() => void remove('scene_facts', u.id, 'Quitar información')}>Quitar</button></div>)}
        <Pick label="Personaje" empty="Elige" value={use.entity_id} options={opts(people.filter((x) => cast.some((c) => c.entity_id === x.id)))} onChange={(v) => setUse({ ...use, entity_id: v })} /><Pick label="Hecho" empty="Elige" value={use.fact_id} options={opts(facts, 'statement')} onChange={(v) => setUse({ ...use, fact_id: v })} /><button disabled={!use.entity_id || !use.fact_id} onClick={() => { void save('scene_facts', { scene_id: row.id, ...use }, 'Usar información'); setUse({ entity_id: '', fact_id: '' }) }}>Añadir</button></section>
      <section className="row"><button onClick={async () => { await flush(); setAi(true) }}>Pedir ayuda a Claude</button><button disabled={!draft.content.trim()} onClick={() => void toDiscord()}>Preparar para Discord</button><Confirm ask="Borrar escena" onYes={() => { void remove('scenes', row.id, `Borrar «${row.title}»`); go('escritura') }}>Borrar escena</Confirm></section>
    </aside>
    {ai && <SceneAi scene={row.id} onClose={() => setAi(false)} onUse={(t) => { set({ content: `${draft.content.trimEnd()}\n\n${t}`.trimStart(), ai_assisted: 1 }); setAi(false) }} />}
  </>
}
function SceneAi({ scene, onClose, onUse }: { scene: string; onClose: () => void; onUse: (t: string) => void }) {
  const [task, setTask] = useState('continuar')
  const [q, setQ] = useState('')
  return <Dialog title="Ayuda de Claude" onClose={onClose} wide><Pick label="Qué necesitas" value={task} options={[['continuar', 'Continuar la escena'], ['extraer', 'Proponer fichas y hechos a partir del texto']]} onChange={setTask} />{task === 'continuar' && <Text label="Indicación (opcional)" value={q} placeholder="Que termine en silencio" onChange={setQ} />}
    <Ask args={{ task, scene_id: scene, question: q }} result={(r) => task === 'extraer' ? <p>{r.proposals} propuestas añadidas a la <a href="#/bandeja">bandeja de revisión</a>.</p> : <><p className="read pre">{r.output}</p><button className="primary" onClick={() => onUse(r.output)}>Añadir al final de la escena</button></>} /></Dialog>
}
/** Muestra lo que se enviará antes de enviarlo y ejecuta la consulta. */
export function Ask({ args, result }: { args: Row; result: (r: Row) => React.ReactNode }) {
  const [prev, setPrev] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<Row>()
  const st = useData('ai.status').data
  const key = JSON.stringify(args)
  useEffect(() => { setPrev(undefined); setOut(undefined) }, [key])
  if (st && !st.settings.enabled) return <p className="note">Claude está desactivado. <a href="#/claude">Actívalo aquí</a>; todo lo demás funciona sin él.</p>
  return <><div className="row"><button disabled={busy} onClick={() => void call<string>('ai.preview', args).then(setPrev, (e: Error) => toast(e.message, true))}>{WEB ? 'Preparar consulta' : 'Ver qué se enviará'}</button>{!WEB && <button className="primary" disabled={busy} onClick={async () => { setBusy(true); const r = await act('ai.run', args); setBusy(false); if (r) setOut(r) }}>{busy ? 'Claude está respondiendo…' : 'Enviar a Claude'}</button>}</div>
    {WEB && prev && <Paste prompt={prev} args={args} onDone={setOut} />}
    {prev && <details open={!WEB}><summary>{WEB ? 'La consulta tiene' : 'Se enviarán'} {prev.length.toLocaleString('es')} caracteres</summary><pre className="preview">{prev}</pre></details>}{out && <div className="answer">{result(out)}</div>}</>
}

/** En la web, la consulta se copia a claude.ai y la respuesta se pega de vuelta: sin claves y con tu propia cuenta. */
function Paste({ prompt, args, onDone }: { prompt: string; args: Row; onDone: (r: Row) => void }) {
  const [text, setText] = useState('')
  return <ol className="paste"><li><button className="primary" onClick={() => navigator.clipboard.writeText(prompt).then(() => toast('Consulta copiada.'), () => toast('No se pudo copiar. Ábrela abajo y cópiala a mano.', true))}>Copiar consulta</button></li>
    <li>Pégala en una <a href="https://claude.ai/new" target="_blank" rel="noreferrer">conversación nueva de Claude</a>.</li>
    <li><Text label="Pega aquí la respuesta" rows={6} value={text} onChange={setText} /><button disabled={!text.trim()} onClick={async () => { const r = await act('ai.record', { ...args, output: text }); if (r) onDone(r) }}>Usar respuesta</button></li></ol>
}

const PART: Record<string, string> = { pendiente: 'Sin enviar', enviado: 'Enviado, esperando al staff', aprobado: 'Aprobado', rechazado: 'Necesita cambios' }
export function Discord({ id }: { id?: string }) {
  const { data, error } = useData<Row[]>('list', { table: 'discord_posts' })
  const parts = useData<Row[]>('list', { table: 'discord_parts' }).data ?? []
  const post = data?.find((p) => p.id === id)
  if (!data) return <div className="page"><Load error={error} /></div>
  const sum = (p: string) => { const x = parts.filter((y) => y.post_id === p); return `${x.filter((y) => y.state === 'aprobado').length} de ${x.length} aprobados` }
  return <Page title="Mensajes de Discord" intro="Cada texto se reparte en mensajes de 2.000 caracteres como máximo. Tú marcas cuándo los aprueba el staff." actions={<button className="primary" onClick={() => go('discord/nuevo')}>Preparar un mensaje</button>}>
    <div className="split"><div className="side">{data.map((p) => <a key={p.id} className="line" aria-current={p.id === id ? 'true' : undefined} href={`#/discord/${p.id}`}>{p.title}<small>{sum(p.id)}</small></a>)}{!data.length && <p className="muted">Aún no hay mensajes.</p>}</div>
      {id === 'nuevo' || post ? <Post key={id} post={post} parts={parts.filter((x) => x.post_id === id)} /> : <Empty title="Elige un mensaje">También puedes enviar aquí una escena desde Escritura.</Empty>}</div>
  </Page>
}
function Post({ post, parts }: { post?: Row; parts: Row[] }) {
  const [title, setTitle] = useState(post?.title ?? '')
  const [text, setText] = useState(post?.content ?? '')
  const [split, setSplit] = useState<string[]>([])
  useEffect(() => { let on = true; void call<string[]>('discord.split', { text }).then((r) => { if (on) setSplit(r) }, () => {}); return () => { on = false } }, [text])
  const dirty = !post || post.title !== title || post.content !== text
  const put = async () => { const r = await act('discord.save', { id: post?.id, title, content: text, scene_id: post?.scene_id, ai_assisted: post?.ai_assisted }, 'Mensaje guardado.'); if (r) go(`discord/${r.id}`) }
  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast('Copiado.'), () => toast('No se pudo copiar. Selecciona el texto y usa Ctrl+C.', true))
  const row = (p: Row, r: Row) => save('discord_parts', { id: p.id, ...r }, 'Estado del mensaje')
  return <div><Text label="Título" value={title} onChange={setTitle} /><Text label="Texto completo" rows={10} value={text} onChange={setText} hint={`${text.length.toLocaleString('es')} caracteres en ${split.length} ${split.length === 1 ? 'mensaje' : 'mensajes'}`} />
    <div className="row"><button className="primary" disabled={!dirty} onClick={() => void put()}>Guardar y repartir</button>{post && <Confirm ask="Borrar mensaje" onYes={() => { void remove('discord_posts', post.id, `Borrar ${post.title}`); go('discord') }}>Borrar</Confirm>}</div>
    {post?.ai_assisted ? <p className="note">Este texto tiene partes escritas con Claude. Las normas de tu servidor no permiten usar IA en los textos de entrenamiento.</p> : null}
    {dirty && post && <p className="note">Hay cambios sin guardar. Los mensajes que no cambien conservarán su aprobación.</p>}
    {parts.map((p, i) => <section key={p.id} className={`part p-${p.state}`}><div className="row between"><h3>Mensaje {i + 1} de {parts.length} <small>{p.content.length.toLocaleString('es')} caracteres</small></h3><button onClick={() => void copy(p.content)}>Copiar</button></div><p className="read pre">{p.content}</p>
      <div className="row end"><Pick label="Estado" value={p.state} options={Object.entries(PART)} onChange={(v) => void row(p, { state: v, approved_at: v === 'aprobado' ? new Date().toISOString() : null })} /><Note p={p} /></div></section>)}</div>
}
function Note({ p }: { p: Row }) { const { draft, set } = useDraft('discord_parts', p, 'Nota del staff'); return <div className="grow"><Text label="Nota del staff" value={draft.staff_note} onChange={(v) => set({ staff_note: v })} />{p.approved_at && <small className="muted">Aprobado el {new Date(p.approved_at).toLocaleDateString('es')}</small>}</div> }
