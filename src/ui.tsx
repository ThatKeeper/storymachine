import { type CSSProperties, type ReactNode, useEffect, useId, useState } from 'react'
import { type Row, type SaveState, useData } from './api'
import { useLeave } from './motion'

export const STATS = ['Fuerza', 'Constitución', 'Inteligencia', 'Arcano', 'Carisma', 'Destreza']
export const KINDS: Record<string, string> = { personaje: 'Personaje', deidad: 'Deidad', lugar: 'Lugar', faccion: 'Facción', pueblo: 'Pueblo', objeto: 'Objeto', concepto: 'Concepto' }
export const STATUS: Record<string, string> = { canon: 'Canon', borrador: 'Borrador', rumor: 'Rumor', descartado: 'Descartado', referencia: 'Referencia', obsoleto: 'Obsoleto' }

export function Page({ title, intro, actions, children }: { title: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return <div className="page"><header className="page-head"><div><h1>{title}</h1>{intro && <p className="intro">{intro}</p>}</div>{actions && <div className="row">{actions}</div>}</header>{children}</div>
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}{hint && <small>{hint}</small>}</div>
}
export function Text({ label, value, onChange, hint, rows, placeholder, type }: { label: string; value: string; onChange: (v: string) => void; hint?: string; rows?: number; placeholder?: string; type?: string }) {
  return <Field label={label} hint={hint}>{(id) => rows
    ? <textarea id={id} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    : <input id={id} type={type ?? 'text'} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}</Field>
}
export function Num({ label, value, onChange, min, max }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return <Field label={label}>{(id) => <input id={id} type="number" value={Number.isFinite(value) ? value : ''} min={min} max={max} onChange={(e) => { const v = e.target.valueAsNumber; if (Number.isFinite(v)) onChange(Math.trunc(v)) }} />}</Field>
}
export function Pick({ label, value, onChange, options, empty }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; empty?: string }) {
  return <Field label={label}>{(id) => <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{empty !== undefined && <option value="">{empty}</option>}{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</Field>
}
export const Status = ({ s }: { s: string }) => <span className={`status st-${s}`}>{STATUS[s] ?? s}</span>
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><strong>{title}</strong>{children && <div>{children}</div>}</div>
export const Load = ({ error }: { error?: string }) => error ? <Empty title="No se pudo cargar">{error}</Empty> : <p className="muted cargando" role="status">Cargando…</p>
export const Saved = ({ s }: { s: SaveState }) => <span className={`saved ${s}`} role="status">{s === 'guardado' ? 'Guardado' : s === 'pendiente' ? 'Guardando…' : 'Sin guardar'}</span>

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useLeave<HTMLDialogElement>([{ opacity: 1 }, { opacity: 0, transform: 'translateY(10px) scale(.985)' }])
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }}>
    <div className="dialog-head"><h2>{title}</h2><button className="quiet" onClick={onClose}>Cerrar</button></div>{children}</dialog>
}

/** Medidor con los rombos ▰▱ de las fichas de Arkenadia. */
export function Meter({ value, max, n = 14, label }: { value: number; max: number; n?: number; label: string }) {
  const on = max > 0 ? Math.min(n, Math.max(0, (value / max) * n)) : 0
  return <div className="meter" role="img" aria-label={label}>{Array.from({ length: n }, (_, i) => <i key={i} style={{ '--f': Math.min(1, Math.max(0, on - i)), '--i': i } as CSSProperties} />)}</div>
}

/** Botón de dos pasos para acciones que borran o sustituyen algo. */
export function Confirm({ children, ask, onYes }: { children: ReactNode; ask: string; onYes: () => void }) {
  const [on, set] = useState(false)
  useEffect(() => { if (!on) return; const t = setTimeout(() => set(false), 5000); return () => clearTimeout(t) }, [on])
  return <button className={on ? 'danger' : 'quiet'} onClick={() => { if (on) { set(false); onYes() } else set(true) }}>{on ? ask : children}</button>
}

type Cal = { year: number; months: { name: string; season: string; biday: string }[] }
let cal: Cal | undefined
export function useCalendar() { const { data } = useData<Cal>(cal ? null : 'calendar'); if (data) cal = data; return cal ?? data }
export function dayText(c: Cal | undefined, day: number | null | undefined) {
  if (day == null || !c) return 'Sin fecha'
  const y = Math.floor(day / c.year), r = day - y * c.year
  return `${(r % 30) + 1} de ${c.months[Math.floor(r / 30)].name}, año ${y}`
}
export function DayPick({ label, value, onChange }: { label: string; value: number | null; onChange: (d: number | null) => void }) {
  const c = useCalendar()
  const id = useId()
  if (!c) return null
  const y = value == null ? 0 : Math.floor(value / c.year), r = value == null ? 0 : value - y * c.year
  const put = (Y: number, m: number, d: number) => onChange(Y * c.year + m * 30 + Math.min(30, Math.max(1, d || 1)) - 1)
  return <fieldset className="field day"><legend>{label}</legend>{value == null
    ? <button type="button" className="quiet" onClick={() => put(0, 0, 1)}>Sin fecha. Poner una</button>
    : <div className="row tight">
      <input aria-label="Día" type="number" min={1} max={30} value={(r % 30) + 1} onChange={(e) => put(y, Math.floor(r / 30), e.target.valueAsNumber)} />
      <select aria-label="Mes" id={id} value={Math.floor(r / 30)} onChange={(e) => put(y, +e.target.value, (r % 30) + 1)}>{c.months.map((m, i) => <option key={m.name} value={i}>{m.name}</option>)}</select>
      <input aria-label="Año" type="number" value={y} onChange={(e) => put(Math.trunc(e.target.valueAsNumber || 0), Math.floor(r / 30), (r % 30) + 1)} />
      <button type="button" className="quiet" onClick={() => onChange(null)}>Quitar</button></div>}</fieldset>
}
export const useEntities = (kind?: string) => (useData<Row[]>('list', { table: 'entities', where: kind ? { kind } : {} }).data ?? []).filter((e) => e.status !== 'descartado')
export const opts = (rows: Row[], k = 'name'): [string, string][] => rows.map((r) => [r.id, r[k]])
export const go = (path: string) => { location.hash = '#/' + path }
export const Prose = ({ children }: { children: string }) => <div className="prose">{children.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
