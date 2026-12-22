// Convierte las secciones de los documentos de razas, bestiario y genética en fichas legibles.
// Nada se descarta: lo que no encaja en un hueco conocido se muestra como texto normal.
import type { Row } from './api'

export type Block = { id: string; title: string; text: string }
export type Skill = { name: string; lines: string[]; meta: string[] }
export type Race = { slug: string; name: string; epithet: string; group: string; base?: Race; size: Pair[]; stats: string[]; skills: Skill[]; lore: Block[]; builds: Build[]; notes: string[]; doc: string; section: string }
export type Pair = [string, string]
export type Build = { name: string; text: string; facts: Pair[] }
export type Beast = { stage: string; level: number; tame: string; mount: string; threat: string; size: Pair[]; dice: Pair[]; magic: string[]; skills: Skill[]; lore: Block[]; from: string; to: string; doc: string; section: string }
export type Species = { slug: string; name: string; forms: Beast[] }
export type Trait = { name: string; tier: number; good: boolean; both: boolean; kind: string; cost: string; about: string; effect: string; section: string; doc: string }

export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const slug = (s: string) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const CREDIT = /^(creado|hecho|escrito) por:?( ?y)*$/i
/** Los títulos vienen en mayúsculas y entre corchetes; se leen mejor como frase. */
export function human(s: string) {
  const t = s.replace(/^[➤⟢➣\s]+/, '').replace(/^\[+\s*|\s*\]+$/g, '').replace(/[:\s]+$/, '').trim()
  if (t !== t.toUpperCase()) return t[0].toUpperCase() + t.slice(1)
  return t[0] + t.slice(1).toLowerCase()
}
const clean = (b: string) => b.split('\n').filter((l) => !CREDIT.test(l.trim())).join('\n').trim()
const lines = (b: string) => clean(b).split('\n').map((l) => l.trim()).filter(Boolean)
/** «Altura: 2 m» → ['Altura', '2 m']. Una línea sin nombre continúa la anterior. */
function pairs(b: string): Pair[] {
  const out: Pair[] = []
  for (const l of lines(b)) {
    const m = /^([^:]{2,30}):\s*(.*)$/.exec(l) ?? /^(Fuerza|Constitución|Inteligencia|Arcano|Carisma|Destreza)\s+(.*)$/.exec(l)
    if (m) out.push([m[1], m[2]]); else if (out.length) out.at(-1)![1] += `\n${l}`; else out.push(['', l])
  }
  return out
}
/** Un título que quedó dentro del texto («### FISIONOMÍA») abre su propio apartado. */
function blocks(id: string, title: string, text: string): Block[] {
  const [head, ...rest] = text.split(/^#{1,6} (.+)$/m)
  const out = head.trim() || !rest.length ? [{ id, title, text: head.trim() }] : []
  for (let i = 0; i < rest.length; i += 2) out.push({ id: `${id}-${i}`, title: human(rest[i]), text: rest[i + 1].trim() })
  return out
}
const META = /^(CD:? .*|Acción (Regular|Menor|Mayor|Defensiva).*|Pasiva)\.?$/i
function skills(b: string): Skill[] {
  const out: Skill[] = []
  for (const l of lines(b)) {
    const m = /^([^:.,()]{3,45}):(?:\s+(.*))?$/.exec(l)
    if (META.test(l) && out.length) out.at(-1)!.meta.push(...l.split('|').map((x) => x.trim().replace(/^CD: (?=Pasiva)/, '').replace(/^CD:? /, 'Recarga: ').replace(/\.$/, '')))
    else if (m) out.push({ name: human(m[1]), lines: m[2] ? [m[2].trim()] : [], meta: [] })
    else { if (!out.length) out.push({ name: '', lines: [], meta: [] }); out.at(-1)!.lines.push(l.replace(/^➤\s*/, '')) }
  }
  return out
}
/** Cada ficha empieza en un título de primer nivel entre corchetes. */
function entries(rows: Row[]) {
  const out: Row[][] = []
  for (const r of rows) {
    const last = out.at(-1)
    if (!last || last[0].document_id !== r.document_id || (r.level === 1 && r.heading.startsWith('['))) out.push([r]); else last.push(r)
  }
  return out
}

export function races(rows: Row[]): Race[] {
  const all: Race[] = [], intro = new Map<string, { of: string; block: Block }>()
  for (const [h, ...rest] of entries(rows)) {
    const variant = h.path.includes('/Variantes/'), first = lines(h.body)
    const of = first.find((l) => l.startsWith('Variantes:'))
    if (of) { // Cabecera común de las variantes de una raza.
      const d = rest.find((s) => /^DESCRIP/.test(s.heading))
      if (d) intro.set(h.document_id, { of: of.replace('Variantes:', '').trim(), block: { id: d.id, title: 'Sobre las variantes', text: clean(d.body) } })
      continue
    }
    const r: Race = { slug: slug(human(h.heading)), name: human(h.heading), epithet: first.join(' '), group: variant ? 'Variantes' : h.path.includes('/NPC/') ? 'Solo para el narrador' : 'Jugables', size: [], stats: [], skills: [], lore: [], builds: [], notes: [], doc: h.document_id, section: h.id }
    let building = false
    for (const s of rest) {
      const t = s.heading as string, body = clean(s.body)
      if (CREDIT.test(t)) continue
      if (/^VOL[ÚU]MEN/.test(t)) r.size = pairs(body)
      else if (/^HABILIDADES/.test(t)) {
        const stat = (l: string) => /^[+-]\d+ [^(]*$/.test(l) && l.length < 40 && t.includes('ESTAD')
        r.skills = skills(lines(body).filter((l) => !stat(l)).join('\n')); r.stats.push(...lines(body).filter(stat))
      } else if (/^ESTADÍSTICAS/.test(t)) for (const l of lines(body)) (/\d|\?/.test(l) ? r.stats : r.notes).push(l)
      else if (/^ESTRUCTURAS ESPECIALES/.test(t)) { building = true; if (body) r.notes.push(body) }
      else if (/^Toda (variante|subraza)/.test(t)) r.notes.push(t)
      else if (building) {
        const ls = lines(body), k = ls.findIndex((l) => /^(Coste|Disponible):/.test(l))
        r.builds.push({ name: human(t), text: ls.slice(0, k < 0 ? undefined : k).join('\n'), facts: k < 0 ? [] : pairs(ls.slice(k).join('\n')) })
      } else if (body) r.lore.push(...blocks(s.id, human(t), body))
    }
    const g = intro.get(h.document_id)
    if (g) { r.base = all.find((x) => fold(x.name) === fold(g.of)); r.lore.push(g.block) }
    all.push(r)
  }
  return all.sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || a.name.localeCompare(b.name, 'es'))
}
export const ORDER = ['Jugables', 'Variantes', 'Solo para el narrador']
export const LEVELS = ['Baja', 'Media', 'Alta']

export function beasts(rows: Row[]): Species[] {
  const all = new Map<string, Species>()
  for (const [h, ...rest] of entries(rows)) {
    const [name, extra] = human(h.heading).split(/\s+[-|]\s+/)
    const title = /\|/.test(h.heading) ? `${name} (${extra})` : name
    const b: Beast = { stage: '', level: Math.max(0, LEVELS.findIndex((l) => fold(h.path).includes(fold(l) + '.md'))), tame: 'Sin datos', mount: '', threat: '', size: [], dice: [], magic: [], skills: [], lore: [], from: '', to: '', doc: h.document_id, section: h.id }
    for (const [k, v] of pairs(h.body)) if (k === 'Etapa') b.stage = v.replace(/^Cria$/, 'Cría'); else if (k === 'Amenaza') b.threat = v
    if (extra && title === name) b.stage += `, ${extra.toLowerCase()}`
    const tame = (s: string) => { const m = /(Pasiv|Agresiv|Inexistente)/i.exec(s); return m ? human(m[1].replace(/v$/, 'va')) : 'Sin datos' }
    for (const s of rest) {
      const t = s.heading as string, body = clean(s.body)
      if (/DOMA/.test(t) || (t === 'Pasiva' && !body)) b.tame = tame(t)
      else if (/^TAMAÑO/.test(t)) b.size = pairs(body)
      else if (/^DADOS/.test(t)) b.dice = pairs(body)
      else if (/^MAGIAS/.test(t)) b.magic = lines(body)
      else if (/^HABILIDADES/.test(t)) { const [a, m] = body.split(/\n+MONTURA\n/); b.skills = skills(a); if (m) b.mount = m.trim() }
      else if (/^MONTURA/.test(t)) b.mount = body
      else if (/^PRE-EVOL/.test(t)) b.from = body
      else if (/^EVOLUCI/.test(t)) b.to = body
      else if (/^(Victoria|Derrota)/.test(t)) b.to += `\n${t} ${body}`
      else if (body) b.lore.push(...blocks(s.id, human(t), body))
    }
    const key = slug(title)
    if (!all.has(key)) all.set(key, { slug: key, name: title, forms: [] })
    const sp = all.get(key)!
    if (/[áéíóú]/.test(title)) sp.name = title // Una misma criatura aparece a veces sin acentos.
    sp.forms.push(b)
  }
  for (const s of all.values()) s.forms.sort((a, b) => a.level - b.level)
  return [...all.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

const DECOR = /^[≪≫•❈\s]+$/
export function genetics(rows: Row[]): { traits: Trait[]; tiers: Record<string, string>; rules: Block[] } {
  const traits: Trait[] = [], tiers: Record<string, string> = {}, rules: Block[] = []
  for (const s of rows) {
    const m = /^TIER (\d): (.+)$/.exec(s.heading)
    if (!m) {
      const title = /^[ⒶⒷⒸ]/.test(s.heading) ? s.heading.slice(1).trim() : human(s.heading).replace('Génetica', 'Genética')
      rules.push(...blocks(`${s.level}:${s.id}`, title, s.body.split('\n').filter((l: string) => !DECOR.test(l) || !l.trim()).join('\n').trim()))
      continue
    }
    const good = s.path.includes('positivo'), tier = +m[1]
    tiers[`${tier}${good ? '+' : '-'}`] = human(m[2])
    for (const chunk of s.body.split(/^Rasgo: /m).slice(1)) {
      const [name, ...ls] = chunk.split('\n').filter((l: string) => l.trim() && !DECOR.test(l))
      const f: Record<string, string> = {}
      let k = ''
      for (const l of ls) { const x = /^(Descripción|Tipo|Categoría|Rango|Puntos de Rasgo|Efecto):\s*(.*)$/.exec(l); if (x) { k = x[1]; f[k] = x[2] } else f[k] = `${f[k] ? f[k] + '\n' : ''}${l}` }
      traits.push({ name: name.trim(), tier, good, both: /\//.test(f.Tipo ?? ''), kind: (f['Categoría'] ?? '').replace(/\s*\(.*$/, ''), cost: f['Puntos de Rasgo'] ?? '', about: f['Descripción'] ?? '', effect: f.Efecto ?? '', section: s.id, doc: s.document_id })
    }
  }
  return { traits, tiers, rules }
}
