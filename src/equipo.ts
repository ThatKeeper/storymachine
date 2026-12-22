// Armas, armaduras, escudos y joyería según «Items y minería»: tipos, ranuras, calidad, yunque y la plantilla de Discord.
import type { Thing } from './catalogo'
import { fold } from './codice'
import { STATS } from './ui'

export type Kind = 'arma' | 'armadura' | 'escudo' | 'joyeria'
export type Mineral = { name: string; text: string }
export type Gear = {
  id: string; kind: Kind; type: string; name: string; sub: string; text: string; from: string; link: string
  quality: string; stat: string; ups: number; minerals: Mineral[]; on: boolean
  /** Lo que se deduce de lo anterior y usa el núcleo. */
  stats?: string[]; damage?: string; dance?: string; bonuses?: Record<string, number>; dice?: Record<string, string[]>; life?: number; attack?: number; defense?: number; reduce?: number
}
export type Type = { id: string; kind: Kind; name: string; hands: number; stats: string[]; damage?: string; slots: number; cost: string; notes: string[]; words: RegExp; eg?: string; reduce?: number; dice?: string }

const F = 'Fuerza', C = 'Constitución', I = 'Inteligencia', A = 'Arcano', K = 'Carisma', D = 'Destreza'
const CAC = 'x3 Metal', FAR = 'x2 Metal y x2 Madera', ARC = 'x1 Metal y x2 Runas', HEAVY = ['La acción «Alejarse» tiene +2 turnos de recarga.', 'Reduce en 5 el daño total recibido, salvo efectos de estado.']
const w = (id: string, name: string, stats: string[], damage: string, cost: string, eg: string, words: RegExp, notes: string[] = []): Type => ({ id, kind: 'arma', name, hands: stats.length > 1 || id === 'musical' ? 2 : 1, stats, damage, slots: stats.length > 1 || id === 'musical' ? 3 : 2, cost, eg, words, notes })
export const TYPES: Type[] = [
  w('musical', 'Musical', [K], 'Normal', ARC, 'Todo instrumento', /music|instrumento|aer\w*fono|cor\w*fono|membran\w*fono|idi\w*fono/, ['Permite usar las Réquiem Disonantes.']),
  w('ritual', 'Ritual', [K, A], 'Normal', ARC, 'Bastón adornado, espada ceremonial', /ritual|ceremonial/, ['Permite lanzar hechizos en sus ataques.']),
  w('fuerza', 'De Fuerza', [F], 'Normal', CAC, 'Espada ligera, hacha de guerra, maza pequeña', /espada ligera|hacha|maza pequena/),
  w('fuerza-con', 'Pesada de golpe', [F, C], 'Contundente', CAC, 'Mandoble, martillo de guerra, maza con cadena', /mandoble|martillo|maza/),
  w('fuerza-des', 'Pesada de corte', [F, D], 'Cortante', CAC, 'Katana, sable de caballería, látigo', /katana|sable|latigo/),
  w('fuerza-int', 'Pesada de punta', [F, I], 'Perforante', CAC, 'Espada larga, estoque, lanza', /espada larga|estoque|lanza/),
  w('inteligencia', 'De Inteligencia', [I], 'Cortante', CAC, 'Daga', /daga|cuchillo|punal/),
  w('destreza-fue', 'Pesada a distancia', [D, F], 'Perforante', FAR, 'Ballesta pesada', /ballesta pesada/),
  w('destreza-int', 'Precisa a distancia', [D, I], 'Cortante', FAR, 'Arco grande', /arco/),
  w('destreza', 'De Destreza', [D], 'Normal', FAR, 'Ballesta ligera, kunai', /ballesta|kunai/),
  w('arcano-fue', 'Arcana de contacto', [A, F], 'Normal', ARC, 'Espada imbuible con un hechizo', /imbui/, ['Rango mágico: 0-1 metro.']),
  w('arcano-des', 'Arcana a distancia', [A, D], 'Normal', ARC, 'Bastón grande', /baston|baculo/),
  w('arcano-int', 'Arcana sutil', [A, I], 'Normal', ARC, 'Daga capaz de fundir energía', /daga arcana/, ['Rango mágico: 0-1 metro.']),
  w('arcano', 'Catalizador', [A], 'Normal', ARC, 'Varita, libro, orbe', /cataliza|varita|libro|grimorio|orbe/),
  { id: 'pesada-fue', kind: 'armadura', name: 'Armadura pesada de Fuerza', hands: 0, stats: [C, F], slots: 3, reduce: 5, cost: 'x6 Metal', notes: ['No permite el sigilo.', ...HEAVY], words: /armadura (super )?pesada/ },
  { id: 'pesada-car', kind: 'armadura', name: 'Armadura pesada de Carisma', hands: 0, stats: [C, K], slots: 3, reduce: 5, cost: 'x6 Metal', notes: ['Entrar en Sigilo y Esquivar tienen desventaja.', ...HEAVY], words: /armadura (decorada|noble)/ },
  { id: 'ligera', kind: 'armadura', name: 'Armadura ligera', hands: 0, stats: [C], slots: 2, dice: '1d5', cost: 'x3 Metal y x3 Cuero', notes: ['Permite el sigilo.', '+1d5 Constitución.'], words: /armadura|peto|coraza|tunica/ },
  { id: 'escudo-grande', kind: 'escudo', name: 'Escudo grande', hands: 0, stats: [C], slots: 3, cost: 'x5 Metal', notes: ['No permite el sigilo.', 'La acción «Alejarse» tiene +1 turno de recarga.'], words: /escudo (grande|pesado)|pavés/ },
  { id: 'escudo', kind: 'escudo', name: 'Escudo pequeño', hands: 0, stats: [C], slots: 2, cost: 'x3 Metal', notes: ['Permite el sigilo, salvo con un arma a dos manos.'], words: /escudo|rodela|broquel/ },
  { id: 'joyeria', kind: 'joyeria', name: 'Joyería', hands: 0, stats: [], slots: 2, cost: 'x1 Hierro y x1 Runas', notes: ['No se puede mejorar en el yunque.'], words: /joya|joyer|anillo|collar|amuleto|pendiente|brazalete|colgante|diadema|corona/ },
]
export const KIND: Record<Kind, string> = { arma: 'Arma', armadura: 'Armadura', escudo: 'Escudo', joyeria: 'Joyería' }
export const QUALITY = ['Común', 'Raro', 'Épico', 'Legendario', 'Mítico']
export const typeOf = (g: Gear) => TYPES.find((t) => t.id === g.type)
export const typeName = (t: Type) => `${t.name}${t.kind === 'arma' ? ` (${t.stats.join(' + ')}, ${t.hands === 2 ? 'dos manos' : 'una mano'})` : ''}`
/** Ranuras de mineral: las de su tipo y una más al llegar a +5 en el Yunque Arcano. */
export const slotsOf = (g: Gear) => (typeOf(g)?.slots ?? 2) + (g.ups >= 5 ? 1 : 0)
export const plusOf = (g: Gear) => QUALITY.indexOf(g.quality) + 1 + g.ups
export const blankGear = (kind: Kind = 'arma', type = ''): Gear => ({ id: crypto.randomUUID(), kind, type, name: '', sub: '', text: '', from: '', link: '', quality: 'Común', stat: TYPES.find((t) => t.id === type)?.stats[0] ?? '', ups: 0, minerals: [], on: false })

const statOf = (s: string) => { const f = fold(s).trim(); return STATS.find((x) => fold(x) === f || (f.length >= 3 && fold(x).startsWith(f.replace(/\.$/, '')))) }
type Sum = { bonuses: Record<string, number>; dice: Record<string, string[]>; life: number; attack: number; defense: number; reduce: number }
/** Suma solo lo que siempre se aplica. Un efecto con condiciones («al sanar…») se lee, no se calcula. */
export function effect(text: string, s: Sum): boolean {
  let all = true
  for (const p of fold(text).replace(/\.\s*$/, '').split(/ y (?=\+|aumenta)/)) {
    const st = /^\+\s*(\d+)(d\d+)?\s+(?:a|al|en|de)?\s*(?:las\s+)?(?:tiradas? de\s+)?(\p{L}+)$/u.exec(p.trim()), who = st && statOf(st[3])
    const life = /^(?:aumenta la )?vida maxima en \+?(\d+)(?: puntos)?$/.exec(p.trim().replace(/^\+(\d+) (?:a|de) (?:la )?vida(?: maxima)?$/, 'vida maxima en +$1')), cut = /^(?:permite )?reduc\w+ en -?(\d+) el dano total recibido/.exec(p.trim())
    if (st && who) { if (st[2]) (s.dice[who] ??= []).push(st[1] + st[2]); else s.bonuses[who] = (s.bonuses[who] ?? 0) + +st[1] }
    else if (st && !st[2] && /^(ataque|defensa)$/.test(st[3])) s[st[3] === 'ataque' ? 'attack' : 'defense'] += +st[1]
    else if (life) s.life += +life[1]
    else if (cut) s.reduce += +cut[1]
    else all = false
  }
  return all
}
export const counts = (text: string) => effect(text, { bonuses: {}, dice: {}, life: 0, attack: 0, defense: 0, reduce: 0 })
/** Calcula lo que aporta la pieza y lo guarda con ella. */
export function seal(g: Gear): Gear {
  const t = typeOf(g), s: Sum = { bonuses: g.stat ? { [g.stat]: plusOf(g) } : {}, dice: t?.dice ? { [C]: [t.dice] } : {}, life: 0, attack: 0, defense: 0, reduce: t?.reduce ?? 0 }
  const minerals = g.minerals.filter((m) => m.name.trim() || m.text.trim())
  for (const m of minerals) effect(m.text, s)
  const f = fold(`${g.sub} ${g.text}`), dance = t?.id !== 'musical' ? undefined : /(aer|cor)\w*fono/.test(f) ? 'Cortante' : /(membran|idi)\w*fono/.test(f) ? 'Contundente' : undefined
  return { ...g, minerals, name: g.name.trim(), stats: t?.stats ?? [], damage: t?.damage, dance, ...s }
}
/** «+3 Carisma, +1d5 Carisma, +10 de vida» */
export function adds(g: Gear): string[] {
  const x = seal(g)
  return [...Object.entries(x.bonuses!).filter(([, n]) => n).map(([s, n]) => `+${n} ${s}`), ...Object.entries(x.dice!).flatMap(([s, d]) => d.map((y) => `+${y} ${s}`)), ...(x.life ? [`+${x.life} de vida`] : []), ...(x.attack ? [`+${x.attack} al atacar`] : []), ...(x.defense ? [`+${x.defense} al defender`] : []), ...(x.reduce ? [`−${x.reduce} al daño recibido`] : [])]
}
/** La tirada del arma o de la defensa: dado principal, sus bonos y dados, y la mitad de la segunda estadística. */
export function rollOf(g: Gear, base: Record<string, number>, bonus: Record<string, number>, dice: Record<string, string>): string {
  const x = seal(g), [a, b] = x.stats ?? []
  if (!a) return ''
  const flat = (bonus[a] ?? 0) + (g.kind === 'arma' ? x.attack! : x.defense!)
  return [`1d${base[a]}`, flat ? `${flat}` : '', dice[a], b ? `1d${Math.max(1, Math.floor(base[b] / 2))}` : ''].filter(Boolean).join('+').replace(/\+-/g, '-')
}
/** La defensa con todo lo puesto a la vez, igual que la suma el combate. */
export function defenseOf(gear: Gear[], base: Record<string, number>, bonus: Record<string, number>, dice: Record<string, string>): string {
  const on = gear.filter((g) => g.on && g.kind !== 'arma').map(seal), flat = (bonus[C] ?? 0) + on.reduce((n, g) => n + g.defense!, 0)
  return [`1d${base[C]}`, flat ? `${flat}` : '', dice[C], ...on.map((g) => (g.stats![1] ? `1d${Math.max(1, Math.floor(base[g.stats![1]] / 2))}` : ''))].filter(Boolean).join('+').replace(/\+-/g, '-')
}
/** Lo mínimo y lo máximo que puede salir en «1d5+3+1d5». */
export function range(expression: string): [number, number] {
  let lo = 0, hi = 0
  for (const [, s, n, , f] of expression.matchAll(/([+-]?)(\d+)(d(\d+))?/g)) { const k = s === '-' ? -1 : 1; lo += k * +n; hi += k * +n * (f ? +f : 1) }
  return [lo, hi]
}
export const damageOf = (g: Gear, dances: boolean) => (dances && g.dance) || g.damage

/** ¿Sirve ese mineral para esa pieza? El texto es el del documento: «Armas de carisma», «Escudos pesados»… */
export function fits(whom: string, t: Type): boolean {
  const f = fold(whom)
  if (t.kind === 'joyeria') return /joyer/.test(f)
  if (t.kind === 'arma') return /cualquier arma/.test(f) || t.stats.some((s) => new RegExp(`armas? de .*${fold(s)}`).test(f))
  if (t.kind === 'escudo') return /escudo/.test(f) && (!/pesad/.test(f) || t.id === 'escudo-grande')
  return /armadura/.test(f) && (t.id === 'ligera' ? /ligera/.test(f) || !/pesada/.test(f) : /pesada/.test(f) || !/ligera/.test(f))
}
export const mineralsFor = (g: Gear, things: Thing[]): Mineral[] => { const t = typeOf(g); return t ? things.filter((x) => x.group === 'Minerales').flatMap((x) => x.facts.filter(([k]) => fits(k, t)).map(([, text]) => ({ name: x.name, text }))) : [] }

/** Lo que dicen las reglas de una pieza. Informa, no bloquea. */
export function pieceNotes(g: Gear, things: Thing[]): string[] {
  const t = typeOf(g), out: string[] = [], n = slotsOf(g), names = g.minerals.map((m) => fold(m.name)).filter(Boolean), can = mineralsFor(g, things), who = g.name || 'La pieza'
  if (!t) return [`${who}: falta elegir el tipo para calcular su tirada.`]
  if (names.length > n) out.push(`${who} lleva ${names.length} minerales y tiene ${n} ranuras.`)
  if (new Set(names).size < names.length) out.push(`${who} repite un mineral, y no se puede.`)
  for (const m of g.minerals) if (things.some((x) => x.group === 'Minerales' && fold(x.name) === fold(m.name)) && !can.some((x) => fold(x.name) === fold(m.name))) out.push(`${m.name} no se usa en ${t.kind === 'arma' ? `armas de ${t.stats.join(' + ')}` : t.name.toLowerCase()}.`)
  if (g.ups && t.kind === 'joyeria') out.push('La joyería no se puede mejorar en el yunque.')
  if (g.ups > 5) out.push(`${who}: el Yunque Arcano llega como mucho a +5.`)
  return out
}
/** Lo que se puede llevar a la vez. */
export function wornNotes(gear: Gear[]): string[] {
  const on = gear.filter((g) => g.on), of = (k: Kind) => on.filter((g) => g.kind === k), out: string[] = []
  const arms = of('arma'), two = arms.filter((g) => typeOf(g)?.hands === 2), big = on.filter((g) => g.type === 'escudo-grande'), small = on.filter((g) => g.type === 'escudo')
  if (two.length && arms.length > 1) out.push(`${two[0].name} es a dos manos: no puede llevar otra arma.`)
  else if (arms.length > 2) out.push(`Lleva ${arms.length} armas y el máximo son 2.`)
  if (big.length && (arms.length > 1 || two.length)) out.push('Con un escudo grande no puede llevar una segunda arma ni una a dos manos.')
  if (big.length > 1 || (big.length && small.length) || small.length > 2) out.push('Puede llevar 2 escudos ligeros o 1 pesado.')
  if (small.length && two.length) out.push('Con un escudo pequeño y un arma a dos manos no puede usar el sigilo.')
  if (of('armadura').length > 1) out.push('Solo puede llevar 1 armadura completa.')
  if (of('joyeria').length > 1) out.push('Solo puede llevar 1 joyería.')
  return out
}
/** Se pone o se quita. Armadura y joyería van de una en una: la nueva sustituye a la anterior. */
export const wear = (gear: Gear[], id: string): Gear[] => { const g = gear.find((x) => x.id === id)!; return gear.map((x) => (x.id === id ? { ...x, on: !x.on } : !g.on && x.kind === g.kind && (g.kind === 'armadura' || g.kind === 'joyeria') ? { ...x, on: false } : x)) }

/* ---------- La plantilla de Discord ---------- */
const clean = (l: string) => l.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]|__|~~|\|\|/g, '').replace(/^[\s>#➤➣➢❖◆◇•⟢-]+/, '').trim()
const deco = (l: string) => /^[\s╔╗╚╝═≪≫•❈▰▱│║─╭╮╰╯◆◇*_`#>]*$/.test(l)
const hole = (s: string) => (/^\[?(texto|mineral|efecto|rareza|nombre)\]?$/i.test(s) ? '' : s)

function guess(sub: string, stat?: string): Type | undefined {
  const f = fold(sub), named = STATS.filter((s) => new RegExp(`\\b${fold(s).slice(0, 4)}`).test(f) || (s === C && /\bcons?\b/.test(f)))
  const pair = (l: Type[]) => l.find((t) => named.length > 1 && t.stats.length === named.length && t.stats.every((s) => named.includes(s)))
  if (/armadura/.test(f)) return /pesada/.test(f) ? TYPES.find((t) => t.id === (named.includes(K) ? 'pesada-car' : 'pesada-fue')) : pair(TYPES.filter((t) => t.kind === 'armadura')) ?? TYPES.find((t) => t.id === 'ligera')
  if (/escudo/.test(f)) return TYPES.find((t) => t.id === (/grande|pesad/.test(f) ? 'escudo-grande' : 'escudo'))
  const arms = TYPES.filter((t) => t.kind === 'arma')
  return pair(arms) ?? TYPES.find((t) => t.words.test(f)) ?? arms.find((t) => named.length === 1 && t.stats.length === 1 && t.stats[0] === named[0] && t.id !== 'musical') ?? (stat && /arma|espada/.test(f) ? arms.find((t) => t.stats.length === 1 && t.stats[0] === stat && t.id !== 'musical') : undefined)
}
/** Lee una o varias fichas pegadas desde Discord, con o sin sus adornos. */
export function readGear(paste: string, things: Thing[]): Gear[] {
  const parts = paste.replace(/\r/g, '').split(/^.*FICHA DE (?:ARMA|ARMADURA|EQUIPO|ESCUDO|JOYER).*$/im)
  return parts.map((part): Gear | null => {
    const g = blankGear(), body: string[] = []
    let at = '', quality = ''
    for (const raw of part.split('\n')) {
      if (deco(raw)) { if (at === 'text' && body.length) at = ''; continue }
      const l = clean(raw), m = /^(creado en|nombre|tipo(?: de [^:]+)?|descripci[oó]n|calidad|rareza|mejoras?|minerales?|imagen de referencia)\s*(?::\s*(.*))?$/i.exec(l)
      if (m && (m[2] !== undefined || /^(minerales|descripci|imagen)/i.test(m[1]))) {
        const k = fold(m[1]), v = hole((m[2] ?? '').trim())
        at = ''
        if (k === 'creado en') { const u = /\[([^\]]*)\]\(\s*<?(https?:[^)\s>]+)/.exec(raw) ?? /()(https?:\S+)/.exec(raw); g.from = hole(u ? u[1] : v); g.link = u?.[2] ?? '' }
        else if (k === 'nombre') g.name = v
        else if (k.startsWith('tipo')) { g.sub = v; if (/armadura/.test(k) && !/arma\b/.test(k) && v) g.sub = /armadura/i.test(v) ? v : `Armadura ${v}` }
        else if (k.startsWith('descripci')) { at = 'text'; if (v) body.push(v) }
        else if (k === 'calidad' || k === 'rareza') quality = v
        else if (k.startsWith('mejora')) g.ups = Math.min(5, +(/\d+/.exec(v)?.[0] ?? 0))
        else if (k.startsWith('mineral')) at = 'min'
        continue
      }
      if (at === 'text') { if (hole(l)) body.push(l) }
      else if (at === 'min') {
        const b = /^[^\p{L}`]*\*\*(.+?)\*\*\s*(.*)$/u.exec(raw) ?? /^[^\p{L}`]*(\p{L}[^`:|+(]*?)\s*[:|(]?\s*((?:`|\+|\().*)$/u.exec(raw), name = hole(clean(b ? b[1] : l).replace(/:$/, '')), text = hole(clean(b ? b[2] : '').replace(/^[:|(]\s*/, ''))
        if (name || text) { const c = things.find((x) => x.group === 'Minerales' && fold(x.name) === fold(name)); g.minerals.push({ name: c?.name ?? name, text }) }
      }
    }
    g.text = body.join('\n')
    if (!g.name && !g.sub && !quality && !g.minerals.length) return null
    const q = ['comun', 'rar', 'epic', 'legendari', 'mitic'].findIndex((x) => fold(quality).includes(x)), plus = +(/\+\s*(\d+)(?!\d*d)/.exec(quality)?.[1] ?? 0), stat = /\+\s*\d+\s*(?:a|al|en|de)?\s*(?:la\s+)?(\p{L}+)/u.exec(quality)
    const named = stat && statOf(stat[1]), t = guess(g.sub, named || undefined) ?? guess(g.name, named || undefined)
    g.quality = QUALITY[q >= 0 ? q : Math.min(5, Math.max(1, plus)) - 1]
    if (plus > QUALITY.indexOf(g.quality) + 1 && !g.ups) g.ups = Math.min(5, plus - QUALITY.indexOf(g.quality) - 1)
    if (t) { g.type = t.id; g.kind = t.kind }
    g.stat = named || t?.stats[0] || ''
    // Si la ficha nombra un mineral sin decir qué hace, se toma del documento.
    const can = mineralsFor(g, things)
    g.minerals = g.minerals.map((m) => (m.text ? m : { ...m, text: can.find((x) => fold(x.name) === fold(m.name))?.text ?? '' }))
    return g
  }).filter((g): g is Gear => !!g)
}
const RULE = '▰▱▰▱▰▱▰▱▰▱▰▱▰▱', FEM: Record<string, string> = { Raro: 'Rara', Épico: 'Épica', Legendario: 'Legendaria', Mítico: 'Mítica' }
export const writeGear = (g: Gear) => `╔═══════ ≪ •❈• ≫ ═══════╗
    __**FICHA DE ARMA/ARMADURA**__
╚═══════ ≪ •❈• ≫ ═══════╝
╔══════════════════╗
➤ **__\`\`Creado en:\`\`__** ${g.link ? `[${g.from || 'Enlace'}](${g.link})` : g.from}

➤ **__\`\`Nombre:\`\`__** ${g.name}
 ${RULE}
➤ **__\`\`Tipo de Arma:\`\`__** ${g.sub || typeOf(g)?.name || ''}

➤ **__\`\`Descripción:\`\`__**
${(g.text || ' ').split('\n').map((l) => `➣ **${l}**`).join('\n')}
${RULE}
### ➤__**\`\`Calidad:\`\`**__ ${FEM[g.quality] ?? g.quality}${g.stat ? ` +${plusOf(g)} a ${g.stat.toLowerCase()}` : ''}
➤ __**\`\`Minerales\`\`**__
${g.minerals.map((m) => `➣ **${m.name}** \`\`${m.text}\`\``).join('\n') || '➣ Ninguno'}
╚══════════════════╝
### __**Imagen de referencia:**__`
