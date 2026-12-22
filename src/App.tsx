import { isTauri } from '@tauri-apps/api/core'
import { Component, type ReactNode, useEffect, useRef, useState } from 'react'
import { act, call, flushAll, unsaved, onBus, type Row, toast, useData } from './api'
import { Empty, go } from './ui'
import { Home } from './views/Home'
import { Contradictions, Documents, Inbox, Soon, Timeline } from './views/Canon'
import { World } from './views/World'
import { Discord, Writing } from './views/Story'
import { Combat, Dice, Lab } from './views/Table'
import { Classes, Rules } from './views/Rules'
import { Claude, Settings } from './views/System'

type View = (p: { id?: string; sub?: string }) => ReactNode
const NAV: { name: string; items: [string, string, View][] }[] = [
  { name: 'Inicio', items: [['inicio', 'Inicio', Home]] },
  { name: 'Mundo', items: [['mundo', 'Fichas', World], ['bandeja', 'Bandeja de revisión', Inbox], ['cronologia', 'Cronología', Timeline], ['contradicciones', 'Contradicciones', Contradictions], ['documentos', 'Documentos', Documents], ['proximamente', 'Próximamente', Soon]] },
  { name: 'Historia', items: [['escritura', 'Escritura', Writing], ['discord', 'Mensajes de Discord', Discord]] },
  { name: 'Mesa', items: [['combate', 'Combate', Combat], ['dados', 'Dados y desafíos', Dice], ['clases', 'Clases', Classes], ['reglas', 'Reglas', Rules], ['laboratorio', 'Laboratorio', Lab]] },
  { name: 'Aplicación', items: [['claude', 'Claude', Claude], ['ajustes', 'Ajustes y copias', Settings]] },
]
const ROUTES = new Map(NAV.flatMap((g) => g.items.map(([k, , v]) => [k, v] as const)))
export const THEMES: [string, string, string][] = [
  ['zafiro', 'Zafiro', 'Azul nocturno y tipografía de libro. Para escribir muchas horas.'],
  ['prisma', 'Prisma', 'Claro, con pestañas arriba. Para consultar y ordenar el archivo.'],
  ['disordia', 'Disordia', 'Oscuro, compacto y directo. Para dirigir una partida.'],
]
export function setTheme(t: string) {
  document.documentElement.dataset.theme = t
  void call('prefs.set', { value: { theme: t } }).catch((e: Error) => toast(e.message, true))
}

class Boundary extends Component<{ children: ReactNode; k: string }, { e?: Error }> {
  state: { e?: Error } = {}
  static getDerivedStateFromError(e: Error) { return { e } }
  componentDidUpdate(p: { k: string }) { if (p.k !== this.props.k && this.state.e) this.setState({ e: undefined }) }
  render() { return this.state.e ? <div className="page"><Empty title="Esta pantalla falló">Tus datos están guardados. Cambia de pantalla o reinicia la aplicación. Detalle: {this.state.e.message}</Empty></div> : this.props.children }
}

export function App() {
  const [hash, setHash] = useState(location.hash)
  const [find, setFind] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad: boolean; n: number }>()
  const prefs = useData('prefs.get')
  const home = useData('home')
  useEffect(() => { if (prefs.data?.theme) document.documentElement.dataset.theme = prefs.data.theme }, [prefs.data])
  useEffect(() => {
    const h = () => setHash(location.hash)
    const undo = async () => { await flushAll(); const l = await act<string>('undo'); if (l) toast(`Deshecho: ${l}`) }
    const k = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)
      if (e.key === 'k') { e.preventDefault(); setFind(true) }
      else if (e.key === 'z' && !e.shiftKey && !typing) { e.preventDefault(); void undo() }
    }
    const hide = () => { if (document.visibilityState === 'hidden') void flushAll() }
    // Cerrar la pestaña con texto a medio guardar pide confirmación.
    const leave = (e: BeforeUnloadEvent) => { if (unsaved()) { void flushAll(); e.preventDefault() } }
    addEventListener('beforeunload', leave); addEventListener('hashchange', h); addEventListener('keydown', k); document.addEventListener('visibilitychange', hide)
    const off = onBus('toast', (e) => setMsg({ ...(e as CustomEvent).detail, n: Date.now() }))
    let close = () => {}
    if (isTauri()) void import('@tauri-apps/api/window').then(({ getCurrentWindow }) => getCurrentWindow().onCloseRequested(async () => { await flushAll() })).then((f) => { close = f })
    return () => { removeEventListener('beforeunload', leave); removeEventListener('hashchange', h); removeEventListener('keydown', k); document.removeEventListener('visibilitychange', hide); off(); close() }
  }, [])
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(undefined), msg.bad ? 7000 : 3500); return () => clearTimeout(t) }, [msg])
  const [route = 'inicio', id, sub] = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  const key = ROUTES.has(route) ? route : 'inicio'
  const V = ROUTES.get(key)!
  const badge: Record<string, number> = { bandeja: home.data?.proposals, contradicciones: home.data?.contradictions, discord: home.data?.discord }
  return <div className="shell">
    <a className="skip" href="#contenido" onClick={(e) => { e.preventDefault(); document.getElementById('contenido')?.focus() }}>Ir al contenido</a>
    <nav aria-label="Principal">
      <button className="brand" onClick={() => go('inicio')}>Arkenadia</button>
      <button className="find" onClick={() => setFind(true)}>Buscar <kbd>Ctrl K</kbd></button>
      <div className="groups">{NAV.map((g) => { const on = g.items.some(([k]) => k === key); return <div key={g.name} className="group" data-on={on}>
        <button className="group-name" onClick={() => go(g.items[0][0])}>{g.name}</button>
        <ul>{g.items.map(([k, t]) => <li key={k}><a href={`#/${k}`} aria-current={k === key ? 'page' : undefined}>{t}{badge[k] ? <span className="count">{badge[k]}</span> : null}</a></li>)}</ul></div> })}</div>
    </nav>
    <main id="contenido" tabIndex={-1}><Boundary k={hash}><V key={key} id={id} sub={sub} /></Boundary></main>
    {find && <Search onClose={() => setFind(false)} />}
    <div className="toasts" aria-live="polite">{msg && <div key={msg.n} className={msg.bad ? 'toast bad' : 'toast'}>{msg.text}</div>}</div>
  </div>
}

const WHERE: Record<string, string> = { sections: 'Documento', entities: 'Ficha', events: 'Cronología', facts: 'Hecho', scenes: 'Escena', class_tiers: 'Clase' }
function Search({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const { data } = useData<Row[]>(q.trim().length > 1 ? 'search' : null, { q })
  useEffect(() => { ref.current?.showModal() }, [])
  const open = (r: Row) => {
    onClose()
    go(r.tbl === 'sections' ? `documentos/${r.document_id}/${r.ref}` : r.tbl === 'entities' ? `mundo/${r.ref}` : r.tbl === 'scenes' ? `escritura/${r.ref}` : r.tbl === 'class_tiers' ? `clases/${r.ref}` : r.tbl === 'facts' ? 'mundo//hechos' : 'cronologia')
  }
  const rows = data ?? []
  return <dialog ref={ref} className="search" aria-label="Buscar" onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === ref.current) onClose() }}>
    <input autoFocus aria-label="Buscar en todo el mundo" placeholder="Busca un nombre, una regla o una frase del lore" value={q} onChange={(e) => { setQ(e.target.value); setI(0) }}
      onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(x + 1, rows.length - 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)) } else if (e.key === 'Enter' && rows[i]) open(rows[i]) }} />
    <ul>{rows.map((r, n) => <li key={r.tbl + r.ref}><button className={n === i ? 'on' : ''} onClick={() => open(r)}><strong>{r.title.replace(/ ?\[.*\]$/, '')}</strong><small>{WHERE[r.tbl]}{r.document ? `: ${r.document}` : ''}</small><span>{r.snippet}</span></button></li>)}</ul>
    {q.trim().length > 1 && data && !rows.length && <p className="muted">Nada coincide con «{q}». Prueba con menos palabras; los acentos no importan.</p>}
  </dialog>
}
