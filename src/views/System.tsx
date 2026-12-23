import { useEffect, useState } from 'react'
import { act, type Row, useData } from '../api'
import { Confirm, DayPick, Load, Num, opts, Page, Pick, Text, useEntities } from '../ui'
import { PhotoSettings } from '../fotos'
import { openWorld, useStatus, WEB } from '../web'
import { Ask } from './Story'

export function Claude() {
  const { data, error } = useData('ai.status')
  const runs = useData<Row[]>('list', { table: 'ai_runs', order: 'created_at' }).data ?? []
  const people = useEntities().filter((x) => ['personaje', 'deidad'].includes(x.kind))
  const [s, setS] = useState<Row>()
  const [task, setTask] = useState('preguntar')
  const [q, setQ] = useState('')
  const [who, setWho] = useState('')
  const [day, setDay] = useState<number | null>(null)
  useEffect(() => { if (data) setS(data.settings) }, [data])
  if (!data || !s) return <div className="page"><Load error={error} /></div>
  const dirty = JSON.stringify(s) !== JSON.stringify(data.settings)
  const put = (x: Row) => act('ai.settings', { settings: x }, 'Ajustes guardados.')
  return <Page title="Claude" intro={WEB ? 'La aplicación reúne el contexto y tú lo llevas a claude.ai con tu propia cuenta. No se envía nada automáticamente ni se guarda ninguna clave.' : 'Usa el Claude Code de este equipo con tu propia suscripción. La aplicación no te pide ni guarda ninguna clave.'}>
    <div className="cols wide-left"><div>
      <Pick label="Qué quieres hacer" value={task} options={[['preguntar', 'Preguntar sobre el lore y las reglas'], ['interpretar', 'Ver cómo reaccionaría un personaje']]} onChange={setTask} />
      {task === 'interpretar' && <><Pick label="Personaje" empty="Elige" value={who} options={opts(people)} onChange={setWho} /><DayPick label="En qué momento" value={day} onChange={setDay} /></>}
      <Text label={task === 'preguntar' ? 'Pregunta' : 'Situación'} rows={3} value={q} placeholder={task === 'preguntar' ? '¿Quién selló a Naytash y cuándo?' : 'Un desconocido le ofrece un pacto'} onChange={setQ} />
      <Ask args={{ task, question: q, character_id: who, day }} result={(r) => <p className="read pre">{r.output}</p>} />
      {runs.length > 0 && <><h2>Consultas anteriores</h2>{runs.slice(-15).reverse().map((r) => <details key={r.id} className="tier"><summary><strong>{({ preguntar: 'Pregunta', interpretar: 'Reacción', continuar: 'Continuar escena', extraer: 'Extraer fichas' } as Row)[r.task]}</strong><small>{new Date(r.created_at).toLocaleString('es')}{r.status === 'error' ? ', con error' : ''}</small></summary><p className="read pre">{r.output}</p><details><summary>Lo que se envió</summary><pre className="preview">{r.prompt}</pre></details></details>)}</>}</div>
      <aside className="panel">{WEB ? <><h2>Uso</h2><label className="check"><input type="checkbox" checked={s.enabled} onChange={(e) => void put({ ...s, enabled: e.target.checked })} />Usar ayuda de Claude</label><p className="muted">Las fichas y documentos marcados como privados nunca se incluyen en la consulta.</p></> : <><h2>Conexión</h2><p className={data.version ? 'good' : 'warn'}>{data.version ? `Claude Code encontrado: ${data.version}` : 'No se encontró Claude Code en este equipo. Instálalo y ejecuta «claude» una vez para iniciar sesión.'}</p>
        <label className="check"><input type="checkbox" checked={s.enabled} onChange={(e) => void put({ ...s, enabled: e.target.checked })} />Permitir consultas a Claude</label>
        <Pick label="Modelo" value={s.model} options={[...new Set(['haiku', 'sonnet', 'opus', s.model])].map((m) => [m, m[0].toUpperCase() + m.slice(1)])} onChange={(v) => setS({ ...s, model: v })} />
        <Num label="Consultas al día" min={0} max={1000} value={s.max_runs_day} onChange={(v) => setS({ ...s, max_runs_day: v })} /><Num label="Límite mensual en dólares equivalentes" min={0} value={s.max_usd_month} onChange={(v) => setS({ ...s, max_usd_month: v })} /><Num label="Espera máxima en segundos" min={10} max={1800} value={s.timeout_s} onChange={(v) => setS({ ...s, timeout_s: v })} />
        <Text label="Ruta de Claude Code" value={s.path} hint="Déjala vacía para buscarlo automáticamente." onChange={(v) => setS({ ...s, path: v })} /><button className="primary" disabled={!dirty} onClick={() => void put(s)}>Guardar ajustes</button>
        <p className="muted">Hoy: {data.runs_today} de {data.settings.max_runs_day} consultas. Este mes: {data.usd_month.toFixed(2)} $ equivalentes. Es lo que costaría por API; con tu sesión se descuenta de los límites de tu plan.</p></>}</aside></div>
  </Page>
}

const size = (b: number) => `${(b / 1048576).toLocaleString('es', { maximumFractionDigits: 1 })} MB`
export function Settings() {
  const backups = useData<Row[]>('backup.list').data ?? []
  const history = useData<Row[]>('history', { limit: 40 }).data ?? []
  const diag = useData('diagnostics').data
  const [out, setOut] = useState<string>()
  const [file, setFile] = useState<File>()
  const { shared, pending, error } = useStatus()
  return <Page title="Ajustes y copias">
    {WEB && shared !== undefined && <section><h2>Mundo compartido</h2>{shared
      ? <><p>Todo lo que se crea, cambia o borra aquí lo ve cualquiera que entre en la web, y cualquiera puede cambiarlo. {error ? 'Ahora mismo no se puede subir: lo nuevo se guarda en este navegador y se enviará solo.' : 'Está al día.'}</p>{error && <p className="note">{error}{pending > 0 && ` Quedan ${pending} cambios por subir.`}</p>}</>
      : <p>La web aún no tiene una base de datos conectada: por ahora lo que hagas se queda en este navegador y se subirá solo en cuanto la tenga.</p>}</section>}
    <section><div className="row between"><h2>Copias de seguridad</h2><button className="primary" onClick={() => void act('backup.create', {}, 'Copia creada.')}>Hacer una copia ahora</button></div><p className="muted">Cada día se guarda una automáticamente{WEB && ' en este navegador'}. Se conservan las 14 últimas y todas las manuales.{shared && ' Restaurar una devuelve a todos lo que contiene; lo que se haya añadido después no se borra.'}</p>
      {backups.map((b) => <div className="line" key={b.name}><span>{new Date(b.name.slice(0, 10) + 'T' + b.name.slice(11, 19).replace(/-/g, ':') + 'Z').toLocaleString('es')} <small>{b.name.includes('_auto') ? 'Automática' : b.name.includes('antes-de') ? 'Antes de restaurar' : 'Manual'}, {size(b.bytes)}</small></span><Confirm ask={shared ? 'Devolver a todos lo que tiene esta copia' : 'Sustituir el mundo actual por esta copia'} onYes={() => void act('backup.restore', { name: b.name }, 'Mundo restaurado. Se guardó una copia del estado anterior.')}>Restaurar</Confirm></div>)}</section>
    {WEB && <section><h2>Archivo del mundo</h2><p>{shared ? 'Descárgalo de vez en cuando como copia propia; las fotos van como enlaces a esta web. Al abrir un archivo, lo que contiene se añade al mundo de todos.' : 'Tu mundo se guarda en este navegador, no en internet. Descárgalo de vez en cuando: si borras los datos del navegador o cambias de equipo, lo necesitarás.'}</p><div className="row"><button className="primary" onClick={() => void act('world.download', {}, 'Mundo descargado.')}>Descargar mundo</button><label className="button">Elegir archivo para abrir<input className="hidden" type="file" accept=".arkenadia" onChange={(e) => { setFile(e.target.files?.[0]); e.target.value = '' }} /></label>{file && <Confirm ask={shared ? `Añadir ${file.name} al mundo de todos` : `Sustituir el mundo actual por ${file.name}`} onYes={async () => { const f = file; setFile(undefined); await openWorld(f) }}>Abrir {file.name}</Confirm>}</div></section>}
    {WEB && <PhotoSettings />}
    <section><h2>Exportar</h2><p>{WEB ? 'Descarga un zip' : 'Crea una carpeta'} con todas las fichas, historias y documentos en Markdown, para abrir con Obsidian.</p><button onClick={async () => { const p = await act<string>('export', {}, 'Exportación terminada.'); if (p) setOut(p) }}>Exportar a Markdown</button>{!WEB && out && <p className="note">Guardado en {out}</p>}</section>
    <section><h2>Historial de cambios</h2>{!history.length ? <p className="muted">Todavía no hay cambios.</p> : history.map((h) => <div className={`line ${h.undone ? 'undone' : ''}`} key={h.op_id}><span>{h.label} <small>{new Date(h.created_at).toLocaleString('es')}</small></span>{h.undone ? <small>Deshecho</small> : <button className="quiet" onClick={() => void act('undo', { op_id: h.op_id }, 'Cambio deshecho.')}>Deshacer</button>}</div>)}</section>
    {diag && <section><h2>Diagnóstico</h2><p className="muted">Versión {diag.version}, base de datos {diag.schema}, integridad {diag.integrity === 'ok' ? 'correcta' : diag.integrity}. Los datos están en {!WEB ? diag.folder : shared ? 'la base compartida, con una copia en este navegador' : 'este navegador'}.</p></section>}
  </Page>
}
