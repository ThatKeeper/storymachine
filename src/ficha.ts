// La ficha de personaje de Arkenadia: bonos de raza, rasgos de nacimiento y la plantilla para Discord.
import type { Row } from './api'
import { jobText } from './catalogo'
import type { Race, Trait } from './codice'
import { adds, counts, type Gear, typeOf } from './equipo'
import { STATS } from './ui'

export type Slot = { amount: number; options: string[]; exclude: boolean; text: string }
const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`.replace('-', '−'))
export { sign }
/** El dado de una estadística: la base son las caras y los bonos fijos van aparte. «1d5+3». */
/** Junta los dados iguales y deja el bono fijo al final: «1d5+3+1d5» es «2d5+3». */
export function tidy(expression: string): string {
  const dice = new Map<string, number>()
  let flat = 0
  for (const [, s, n, , f] of expression.matchAll(/([+-]?)(\d+)(d(\d+))?/g)) { const k = s === '-' ? -n : +n; if (f) dice.set(f, (dice.get(f) ?? 0) + k); else flat += k }
  return [...dice].filter(([, k]) => k).map(([f, k]) => `${k}d${f}`).join('+') + (flat ? (flat > 0 ? `+${flat}` : flat) : '')
}
export const die = (base: number, bonus = 0, dice = '') => tidy(`1d${base}${bonus < 0 ? bonus : `+${bonus}`}${dice ? `+${dice}` : ''}`)

/** «+3 Arcano o Carisma.» → un hueco de +3 con dos opciones. */
export function slots(r?: Race): Slot[] {
  return (r?.stats ?? []).flatMap((text) => {
    const m = /^(?:Un )?([+-]\d+) (.+?)\.?$/.exec(text)
    if (!m) return []
    const named = STATS.filter((s) => m[2].includes(s)), free = m[2].includes('a elección')
    return free || named.length ? [{ amount: +m[1], options: free ? STATS : named, exclude: m[2].includes('excluyendo'), text }] : []
  })
}
export const pickDefaults = (s: Slot[]) => s.map((x) => (x.options.length === 1 ? x.options[0] : ''))
export function raceBonus(s: Slot[], picks: string[]) {
  const o: Record<string, number> = {}
  s.forEach((x, i) => { if (picks[i]) o[picks[i]] = (o[picks[i]] ?? 0) + x.amount })
  return o
}

export type Gene = { name: string; tier: number; good: boolean; kind: string; effect: string; bonuses: Record<string, number>; life?: number }
export function toGene(t: Trait): Gene {
  const bonuses: Record<string, number> = {}
  for (const [, n, s] of t.effect.matchAll(/([+-]\d+) permanente a (\p{L}+)/gu)) if (STATS.includes(s)) bonuses[s] = +n
  const life = /Constitución te otorga (\d+) puntos de vida/.exec(t.effect)
  return { name: t.name, tier: t.tier, good: t.good, kind: t.kind, effect: t.effect, bonuses, ...(life ? { life: +life[1] } : {}) }
}
/** Puntos de Rasgo: los negativos suman y los positivos restan. */
export const pr = (g: Gene[]) => g.reduce((n, x) => n + (x.good ? -x.tier : x.tier), 0)
/** Lo que dicen las reglas de genética sobre esta combinación. Informa, no bloquea. */
export function geneNotes(g: Gene[], race?: Race): string[] {
  const out: string[] = []
  if (g.length && race?.notes.some((n) => /GENÉTICA/.test(n))) out.push(`${race.name} no puede usar genética.`)
  for (const good of [true, false]) {
    const side = g.filter((x) => x.good === good), what = good ? 'positivos' : 'negativos'
    if (side.filter((x) => x.tier === 1).length > 2) out.push(`Hay más de 2 rasgos ${what} de Tier 1.`)
    if (side.filter((x) => x.tier === 3).length > 1) out.push(`Hay más de 1 rasgo ${what.slice(0, -1)} de Tier 3.`)
  }
  for (const s of STATS) {
    const n = g.filter((x) => x.bonuses[s])
    if (n.some((x) => x.bonuses[s] > 0) && n.some((x) => x.bonuses[s] < 0)) out.push(`${n.map((x) => x.name).join(' y ')} se anulan en ${s}.`)
  }
  const total = pr(g)
  if (total > 0) out.push(`Te quedan ${total} PR: con una narración aprobada podrás usarlos en rasgos positivos.`)
  return out
}

/** Huecos y máximo de materiales por hueco de cada mochila. */
export const BAGS: [number, string, number][] = [[3, 'Básica', 5], [4, 'De Viajero', 6], [5, 'Reforzada', 7], [6, 'De Artesano', 10]]
export const COINS: [string, number][] = [['platino', 1e6], ['oro', 1e4], ['plata', 100], ['cobre', 1]]
export function coins(money: number) { const o: Record<string, number> = {}; for (const [k, n] of COINS) { o[k] = Math.floor(money / n); money -= o[k] * n } return o }

const bar = '▰▱▰▱▰▱▰▱▰▱▰▱▰▱'
const head = (t: string) => `╭───────────◆◇◆───────────╮\n**${t}**\n╰───────────◆◇◆───────────╯`
/** La ficha con el formato de tu servidor, lista para repartir en mensajes. */
export function discordSheet(e: Row, p: Row | undefined, v: Row): string {
  const s = v.sheet, m = coins(s.money), genes = s.genes_json as Gene[], bag = BAGS.find(([n]) => n === s.bag)
  const classes = [...new Set(v.owned.map((t: Row) => t.class_name))].join(', ')
  const stat = (k: string) => {
    const b = [[s.race_json[k], 'raza'], [v.class_bonus[k], 'clases'], [v.gene_bonus[k], 'genética'], [v.item_bonus[k], 'objetos'], [v.gear_bonus[k], 'equipo'], [s.bonuses_json[k], 'otros']].filter(([n]) => n).map(([n, t]) => `${sign(n)} ${t}`).concat(v.dice[k] ? [`+${tidy(v.dice[k])} de pasivas y equipo`] : [])
    return `◇ **${k}:**\n   ➤ **Puntos base:** +${s.stats_json[k]} (1d${s.stats_json[k]})\n   ➤ **Bonificaciones:** ${b.length ? `${b.join(', ')} (${die(s.stats_json[k], v.bonus[k], v.dice[k])})` : ''}`
  }
  const gene = (good: boolean) => ['Anómalo', 'Basal', 'Corporal'].map((k, i) => { const g = genes.filter((x) => x.good === good && x.kind === k); return `➣ **\`${'ⒶⒷⒸ'[i]}\`** ${g.map((x) => `\`[ T${x.tier} | ${good ? '-' : '+'}${x.tier} PR ]\` ${x.name}`).join(', ') || 'Ninguno'}` }).join('\n')
  const levels = [...new Set<number>(v.owned.map((t: Row) => t.level))].sort((a, b) => a - b)
  return [
    '╔════════════════════════╗\n✦✦✦ **FICHA DE PERSONAJE** ✦✦✦\n╚════════════════════════╝',
    [['Nombre', e.name], ['Edad', p?.age], ['Raza', p?.race], ['Clase', classes], ['Trabajo', jobText(p)], ['Nivel', `${s.level}/20`], ['Vida', v.hp], [`Mochila (${bag?.[1] ?? 'propia'})`, `${s.items_json.filter((i: Row) => i.name).length}/${s.bag}`]].map(([k, x]) => `◆ **${k}:** ${x ?? ''} ✦`).join('\n'),
    ...(p?.personality ? [head('PERSONALIDAD'), p.personality] : []), ...(p?.biography ? [head('HISTORIA'), p.biography] : []),
    '╔════════════════════════╗\n✦✦✦ **ATRIBUTOS** ✦✦✦\n╚════════════════════════╝', STATS.map(stat).join('\n\n'),
    `${bar}\n**CLASES POR NIVEL**\n${bar}`, levels.map((l) => v.owned.filter((t: Row) => t.level === l).map((t: Row) => `➣ **\`[Lvl. ${l}]\`** ${t.class_name} — **${t.name}**`).join('\n')).join('\n') || 'Sin clase',
    ...(genes.length ? [`${bar}\n**FICHA GENÉTICA**\n${bar}`, `➤ **RASGOS POSITIVOS:**\n${gene(true)}`, `➤ **RASGOS NEGATIVOS:**\n${gene(false)}`, `➤ **PR Total:** ${pr(genes)}`] : []),
    head('DINERO'), ['cobre', 'plata', 'oro', 'platino'].map((k) => `➤ **${k[0].toUpperCase() + k.slice(1)}:** ${m[k]} monedas`).join('\n'),
    ...(s.gear_json.length ? [head('EQUIPO'), s.gear_json.map((g: Gear) => `➤ **${g.name}**, ${g.sub || typeOf(g)?.name || ''} ${g.quality}${g.on ? ', puesto' : ''}\n   ➣ ${[...adds(g), ...g.minerals.filter((m) => !counts(m.text, g.kind)).map((m) => `${m.name}: ${m.text}`)].join(' | ')}`).join('\n')] : []),
    head('INVENTARIO'), Array.from({ length: Math.max(s.bag, s.items_json.length) }, (_, i) => `➤ **Slot ${i + 1}:** ${s.items_json[i]?.name ? `${s.items_json[i].name} (${s.items_json[i].qty})${s.items_json[i].on ? ', puesto' : ''}` : 'Vacío'}`).join('\n'),
    ...([['escaramuza', 'ESCARAMUZAS'], ['magia', 'MAGIAS'], ['requiem', 'RÉQUIEMS'], ['otro', 'OTROS']].flatMap(([k, t]) => { const l = s.powers_json.filter((x: Row) => x.kind === k); return l.length ? [head(t), l.map((x: Row) => `➤ **${x.name}**${x.tag ? ` (${x.tag})` : ''}`).join('\n')] : [] })),
    ...(s.inventory.trim() ? [s.inventory.trim()] : []),
  ].join('\n\n')
}

/** Recorta la imagen a retrato y la reduce: el mundo entero se guarda en el navegador. */
export async function portrait(file: File): Promise<string> {
  const b = await createImageBitmap(file).catch(() => { throw new Error('No se pudo leer esa imagen. Prueba con JPG, PNG o WebP.') })
  const W = 480, H = 600, k = Math.max(W / b.width, H / b.height), c = document.createElement('canvas')
  c.width = W; c.height = H
  // Si sobra alto se conserva la parte de arriba, donde suele estar la cara.
  c.getContext('2d')!.drawImage(b, (W - b.width * k) / 2, (H - b.height * k) * 0.2, b.width * k, b.height * k)
  b.close()
  const webp = c.toDataURL('image/webp', 0.84)
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.84)
}
