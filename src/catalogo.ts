// Lo que un personaje puede obtener o ejercer, leído de los documentos: objetos, escaramuzas, réquiems y trabajos.
// Un trabajo nuevo escrito con el formato del Artesano aparece solo al importar su documento.
import type { Row } from './api'
import { fold, human, type Pair, slug } from './codice'

export type Kind = 'objeto' | 'escaramuza' | 'magia' | 'requiem' | 'otro'
export type Thing = { slug: string; name: string; kind: Kind; group: string; about: string; facts: Pair[]; job?: string; level?: number; need?: string; doc: string; section: string }
export type Tier = { n: number; name: string; need: string; perks: string[] }
export type Gig = { rank: string; name: string; need: string; about: string; facts: Pair[] }
export type Job = { slug: string; name: string; state: 'completo' | 'parcial' | 'citado'; about: string; tiers: Tier[]; gigs: Gig[]; tool?: string; doc: string; section: string }

export const SOURCES = ['Sistemas/Extras y aun no agregados/', 'Sistemas/Items', 'Sistemas/Magia', 'Sistemas/Gastronom', 'Sistemas/Combate', 'Sistemas/Trabajos', 'Importados/']
export const JOB_STATE: Record<Job['state'], string> = { completo: 'Con todos sus tiers', parcial: 'A medias en los documentos', citado: 'Solo se nombran' }

const ls = (b: string) => b.split('\n').map((l) => l.trim()).filter(Boolean)
const cap = (s: string) => { const t = human(s); return t[0].toUpperCase() + t.slice(1) }
/** «Efecto: +1d5» → ['Efecto', '+1d5']; lo demás queda como texto. */
function split(lines: string[]): { about: string; facts: Pair[] } {
  const about: string[] = [], facts: Pair[] = []
  for (const l of lines) { const m = /^([^:.]{2,28}):\s*(.+)$/.exec(l); if (m) facts.push([m[1], m[2]]); else if (/^(AR|AM|AD)$/.test(l)) facts.push(['Acción', { AR: 'Regular', AM: 'Menor', AD: 'Defensiva' }[l]!]); else about.push(l) }
  return { about: about.join('\n'), facts }
}

export function catalog(rows: Row[]): { things: Thing[]; jobs: Job[] } {
  const things: Thing[] = [], jobs: Job[] = [], tools: { who: string; text: string; row: Row }[] = [], used = new Set<string>()
  const add = (r: Row, t: Omit<Thing, 'slug' | 'doc' | 'section'>) => { let s = slug(t.name), i = 1; while (used.has(s)) s = `${slug(t.name)}-${++i}`; used.add(s); things.push({ ...t, slug: s, doc: r.document_id, section: r.id }) }
  let h1 = '', h2 = '', list = '', doc = '', about = '', job: Job | undefined, gig: Gig | undefined
  for (const r of rows) {
    const h = r.heading as string, body = r.body as string
    if (r.document_id !== doc) { doc = r.document_id; h1 = h2 = list = about = ''; job = gig = undefined }
    if (r.level === 1) { h1 = h; h2 = ''; if (!/^TRABAJO PJ/.test(h)) job = undefined } else if (r.level === 2) h2 = h
    if (/^LISTA \d/.test(h)) list = h
    if (/^DESCRIPCI/.test(h)) about = body

    // Trabajos
    if (/^PASIVA DE TRABAJO/.test(h)) { job = { slug: slug(human(h1)), name: cap(h1), state: 'completo', about, tiers: [{ n: 0, name: 'Pasiva', need: '', perks: [] }], gigs: [], doc: r.document_id, section: r.id }; gig = undefined; jobs.push(job); continue }
    if (job) {
      const t = /^TIER (\d+): (.+)$/.exec(h), g = /^TRABAJO (\S+): (.+)$/.exec(h), need = body.replace(/^Requisitos:\s*/, '')
      if (t) { job.tiers.push({ n: +t[1], name: cap(t[2]), need, perks: [] }); continue }
      if (/^TRABAJO PJ/.test(h)) continue
      if (g) { gig = { rank: cap(g[1]), name: cap(g[2]), need, about: '', facts: [] }; job.gigs.push(gig); continue }
      if (/^TAREA DEL/.test(h) && gig) { gig.about = body; continue }
      if (/^TAREAS/.test(h) && gig) { gig.facts = split(ls(body)).facts; continue }
      if (/^(COMPETENCIA|BONO DE TRABAJO)/.test(h)) { job.tiers.at(-1)!.perks.push(...ls(body)); continue }
    }
    const index = /(?:^|\s)TRABAJO: (\p{Lu}+)/u.exec(h)
    if (index) { jobs.push({ slug: slug(index[1]), name: cap(index[1]), state: 'parcial', about: '', tiers: ls(body).map((l) => { const m = /^Tier (\d+) - (.+)$/.exec(l); return { n: m ? +m[1] : 0, name: m ? m[2] : /\((.+)\)/.exec(l)?.[1] ?? l, need: '', perks: [] } }), gigs: [], doc: r.document_id, section: r.id }); continue }

    // Objetos
    if (/^CAT[ÁA]LOGO/.test(h) || (/^OBJETOS DE/.test(h1) && r.level === 2)) {
      const l = ls(body)
      for (let i = 0; i + 1 < l.length; i += 2) {
        const [name, ...rest] = l[i].split(' · '), tool = /^CAT/.test(h), lvl = /T(\d)/.exec(rest.join(' '))
        add(r, { name, kind: 'objeto', group: tool ? 'Herramientas' : cap(h), about: '', facts: [...(tool ? [['Bono', rest.join(', ')] as Pair] : rest[0] ? [['Rol', rest[0].replace('car.', 'caracteres')] as Pair] : []), ['Receta', l[i + 1]]], job: 'Artesano', level: lvl ? +lvl[1] : 0 })
        const who = tool && / de (\p{Lu}\p{L}*(?:ero|or|ista))$/u.exec(name)
        if (who) tools.push({ who: who[1], text: `${name}: ${rest.join(', ')}`, row: r })
      }
    } else if (/FLECHAS ESPECIALES/.test(h1) && r.level === 2) { const f = split(ls(body)); add(r, { name: cap(h), kind: 'objeto', group: 'Flechas', ...f, job: 'Artesano', level: +(/T(\d)/.exec(f.facts.find(([k]) => k === 'Desbloqueo')?.[1] ?? '')?.[1] ?? 0) }) }
    else if (/^TIPOS DE (COMIDAS|BEBIDAS)/.test(h1) && r.level === 2) {
      const f = split(ls(body)), m = /lvl (\d+) (\p{L}+)/u.exec(body)
      add(r, { name: cap(h), kind: 'objeto', group: /COMIDAS/.test(h1) ? 'Comidas' : 'Bebidas', ...f, ...(m ? { job: m[2], level: +m[1] } : {}) })
    } else if (list && r.level === 3 && /\|/.test(body)) add(r, { name: cap(h), kind: 'objeto', group: 'Minerales', about: '', facts: ls(body.replace(/\s+(?=(?:Armas?|Armaduras?|Escudos|Joyer[íi]a)[^|\n+]*\|)/g, '\n')).map((l): Pair => { const [k, ...v] = l.split('|'); return [k.trim(), v.join('|').trim()] }) })
    else if (/^(?:IV|VI)\. (?:PLANTAS|POCIONES)/.test(h)) for (const l of ls(body)) if (l !== l.toUpperCase()) add(r, { name: cap(l), kind: 'objeto', group: /PLANTAS/.test(h) ? 'Plantas' : 'Pociones', about: '', facts: [] })
    // Escaramuzas y réquiems
    if (/^LISTA DE ESCARAMUZAS/.test(h)) for (const c of body.split(/^Escaramuza: /m).slice(1)) {
      const [name, lead, ...rest] = ls(c), at = rest.findIndex((l) => /^Efecto/.test(l))
      add(r, { name: cap(name), kind: 'escaramuza', group: 'Escaramuzas', about: lead, facts: [['Condiciones', rest.slice(1, at).join('\n')], ['Reacción', rest.slice(at + 1).join('\n')]] })
    }
    const note = r.level === 3 && /^(.+): T(\d)$/.exec(h)
    if (note && /ESCALA/.test(h2)) { const f = split(ls(body)), i = f.facts.findIndex(([k]) => k === 'Descripción'); const lead = i < 0 ? '' : f.facts.splice(i, 1)[0][1]; add(r, { name: note[1], kind: 'requiem', group: cap(/"(.+)"/.exec(h2)?.[1] ?? h2), about: [lead, f.about].filter(Boolean).join('\n'), facts: f.facts.flatMap(([k, v]): Pair[] => { if (k !== 'CD') return [[k, v]]; const [cd, last] = v.split(/\s*\/ Duración: /); return [['Recarga', cd], ...(last ? [['Duración', last] as Pair] : [])] }), level: +note[2] }) }
  }
  // Oficios que solo se conocen por sus recetas o porque un documento los nombra.
  const has = (n: string) => jobs.find((j) => fold(j.name) === fold(n))
  const told = (n: string) => rows.map((r): [Row, string | undefined] => [r, (r.body as string).split(/(?<=\.)\s+|\n/).find((x) => new RegExp(`(oficio|trabajo) de ${n}`).test(x))]).find(([, x]) => x)
  for (const n of new Set(things.flatMap((t) => (t.job ? [t.job] : [])))) if (!has(n)) {
    const t = things.filter((x) => x.job === n), w = told(n)
    jobs.push({ slug: slug(n), name: n, state: 'parcial', about: w?.[1]?.trim() ?? '', tiers: [...new Set(t.map((x) => x.level!))].sort((a, b) => a - b).map((k) => ({ n: k, name: `Nivel ${k}`, need: '', perks: [] })), gigs: [], doc: w?.[0].document_id ?? t[0].doc, section: w?.[0].id ?? t[0].section })
  }
  for (const t of tools) { const j = has(t.who); if (j) j.tool = t.text; else jobs.push({ slug: slug(t.who), name: t.who, state: 'citado', about: '', tiers: [], gigs: [], tool: t.text, doc: t.row.document_id, section: t.row.id }) }
  const farm = rows.find((r) => /Todo granjero/.test(r.body))
  if (farm && !has('Granjero')) jobs.push({ slug: 'granjero', name: 'Granjero', state: 'citado', about: /Todo granjero[^;.]*/.exec(farm.body)![0] + '.', tiers: [], gigs: [], doc: farm.document_id, section: farm.id })
  const o = Object.keys(JOB_STATE)
  return { things, jobs: jobs.sort((a, b) => o.indexOf(a.state) - o.indexOf(b.state) || a.name.localeCompare(b.name, 'es')) }
}

/* ---------- Lo que lleva un personaje ---------- */
export type Held = { name: string; tier: number }
/** Sus trabajos. Los personajes anteriores solo tenían el nombre escrito a mano. */
export const heldJobs = (p?: Row): Held[] => (p?.jobs_json?.length ? p.jobs_json : p?.occupation?.trim() ? [{ name: p.occupation.trim(), tier: 0 }] : [])
/** «Artesano T2 y Barista» */
export const jobText = (p?: Row) => { const j = heldJobs(p).map((x) => (x.tier ? `${x.name} T${x.tier}` : x.name)); return j.length > 1 ? `${j.slice(0, -1).join(', ')} y ${j.at(-1)}` : (j[0] ?? '') }
export const jobRow = (j: Held[]) => ({ jobs_json: j, occupation: j.map((x) => x.name).join(', ').replace(/, ([^,]*)$/, ' y $1') })

export const SPELLS = ['Chispa', 'Menor', 'Avanzada', 'Experta', 'Maestra', 'Dragón']
const NEED = [1, 15, 30, 40, 50, 50], STEP = [5, 15, 30, 40, 50]
const SLOTS = [[1, 0, 0, 0, 0, 0], [2, 1, 1, 0, 0, 0], [3, 2, 1, 0, 0, 0], [4, 3, 2, 1, 0, 0], [5, 4, 3, 2, 1, 1]]
const CHARGES = [[-1, 0, 0, 0, 0, 0], [-1, 3, 1, 0, 0, 0], [-1, 5, 3, 0, 0, 0], [-1, 7, 5, 3, 0, 0], [-1, 10, 8, 5, 2, 1]]
export const NOTES: Record<string, number> = { T1: 5, T2: 25, T3: 40 }
/** Huecos y avisos según los documentos. Cuenta la estadística completa, con sus bonos. Informa, no bloquea. */
export function limits(stats: Record<string, number>, powers: Row[], classes: string[]) {
  const ar = stats.Arcano, at = STEP.filter((n) => ar >= n).length - 1, on = powers.filter((p) => p.on), notes: string[] = []
  const spells = SPELLS.map((name, i) => ({ name, max: SLOTS[at]?.[i] ?? 0, charges: CHARGES[at]?.[i] ?? 0, used: on.filter((p) => p.kind === 'magia' && p.tag === name).length }))
  const tricks = { max: Math.min(5, Math.floor(stats['Inteligencia'] / 10)), used: on.filter((p) => p.kind === 'escaramuza').length }
  for (const p of powers) {
    const i = SPELLS.indexOf(p.tag)
    if (p.kind === 'magia' && i >= 0 && ar < NEED[i]) notes.push(`${p.name} pide ${NEED[i]} de Arcano.`)
    if (p.kind === 'requiem' && stats.Carisma < (NOTES[p.tag] ?? 0)) notes.push(`${p.name} pide ${NOTES[p.tag]} de Carisma.`)
  }
  for (const s of spells) if (s.used > s.max) notes.push(`Llevas ${s.used} de categoría ${s.name} y tienes ${s.max} ${s.max === 1 ? 'hueco' : 'huecos'}.`)
  if (tricks.used > tricks.max) notes.push(`Llevas ${tricks.used} ${tricks.used === 1 ? 'escaramuza' : 'escaramuzas'} y tienes ${tricks.max} ${tricks.max === 1 ? 'hueco' : 'huecos'}.`)
  if (powers.some((p) => p.kind === 'escaramuza') && !classes.includes('Errante')) notes.push('Las escaramuzas piden la clase Errante.')
  if (powers.some((p) => p.kind === 'requiem') && powers.some((p) => p.kind === 'magia')) notes.push('Maldición del Cantor: quien toca réquiems no puede usar magia.')
  return { spells, tricks, notes }
}
