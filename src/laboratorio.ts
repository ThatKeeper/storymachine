// Lee el texto de las habilidades y lo convierte en algo que el laboratorio puede jugar.
// Lo que no se entiende se dice: nunca se inventa un efecto.
import type { Row } from './api'
import { type Beast, fold, type Skill as Written } from './codice'
import { type Gear, handsOf } from './equipo'
import { STATS } from './ui'

export type Body = { stats: Record<string, number>; bonus: Record<string, number>; count: Record<string, number>; kind?: string }
export type Effect = { nombre: string; turnos: number } & Record<string, unknown>
export type Move = { id: string; name: string; from: string; text: string; slot: string; says: string; skill?: Row; traits?: Row; state?: Row; why?: string; /** Lo que añade a su sigilo cuando es de noche. */ night?: Row; /** La lleva, pero no preparada: empieza sin marcar. */ idle?: boolean }
export type Strike = { name: string; stat: string; extra: string; kind: string }

const WORDS: Record<string, number> = { un: 1, una: 1, 'un(1)': 1, dos: 2, doble: 2, tres: 3, cuatro: 4, cinco: 5 }
const num = (s: string | undefined, or = 1) => s == null ? or : WORDS[s.toLowerCase()] ?? (/^\d+d\d+$/.test(s) ? Math.round((+s.split('d')[0] * (+s.split('d')[1] + 1)) / 2) : Number(s) || or)
const S = '(Fuerza|Constitución|Inteligencia|Arcano|Carisma|Destreza)', N = '(un\\(1\\)|una?|dos|tres|cuatro|cinco|\\d+(?:d\\d+)?)'
const rx = (s: string) => new RegExp(s.replaceAll('«S»', S).replaceAll('«N»', N), 'i')
const stat = (s: string) => STATS.find((x) => fold(x) === fold(s)) ?? ''
const KINDS: [RegExp, string][] = [[/t[oó]xico/i, 'Tóxico'], [/cortante/i, 'Cortante'], [/carn[ií]fice/i, 'Carnífice'], [/el[eé]ctrico/i, 'Eléctrico'], [/g[eé]lido/i, 'Gélido'], [/daño an[oó]malo|, an[oó]malo|– an[oó]malo/i, 'Anómalo'], [/debilitante/i, 'Debilitante'], [/contundente/i, 'Contundente'], [/perforante/i, 'Perforante'], [/s[ií]smico/i, 'Sísmico'], [/ps[ií]quico/i, 'Psíquico'], [/daño (?:de tipo )?sagrado|– sagrado/i, 'Sagrado'], [/(?:daño|tipo) corrupto/i, 'Corrupto'], [/radiante/i, 'Radiante'], [/[aá]cido/i, 'Ácido'], [/sangrado/i, 'Sangrado']]
const kindsIn = (t: string) => KINDS.map(([r, k]) => [t.search(r), k] as const).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]).map(([, k]) => k)

/** Dado de una estadística de este combatiente, entero o a medias, con o sin su bono fijo. */
const die = (b: Body, s: string, part = 1, plain = false) => `${b.count[s] ?? 1}d${Math.max(1, Math.floor((b.stats[s] ?? 1) * part))}${!plain && b.bonus[s] ? `+${b.bonus[s]}`.replace('+-', '-') : ''}`
const full = (b: Body, s: string) => (b.count[s] ?? 1) * (b.stats[s] ?? 1)
const add = (...l: (string | false | undefined)[]) => l.filter(Boolean).join('+').replaceAll('+-', '-')

const STUN = (turnos: number, x: Row = {}): Effect => ({ nombre: 'Aturdido', turnos, sin_atacar: true, ...x })
const BLEED = (turnos: number): Effect => ({ nombre: 'Sangrando', turnos, vida_pct: 5, defensa_pct: 25 })

/** Turnos de los que habla una frase. */
const turns = (t: string, or = 1) => { const m = rx('(?:durante|por|dura|duración de|causan? un aturdimiento decidido por|último|próximos|siguientes)(?: hasta| un total de| los| siguientes| próximos| máximo)*\\s+«N»(?:\\s+turnos?|\\s*[–—]|[.,)]|$)').exec(t) ?? rx('«N»\\s+turnos?').exec(t); return m ? num(m[1], or) : or }

type Input = { id: string; name: string; from: string; text: string; action?: string | null; cd?: number | null; passive?: boolean; creature?: boolean }

export function read(i: Input, b: Body): Move {
  const text = i.text.replace(/\*+|``?/g, '').trim(), t = text.split(/\n+/).map((l) => l.trim().replace(/([^.:,;])$/, '$1.')).join(' ').replace(/\s+/g, ' ')
  const out: Move = { id: i.id, name: i.name, from: i.from, text, slot: '', says: '' }
  const no = (why: string): Move => ({ ...out, why, says: why })
  const has = (r: string | RegExp) => (typeof r === 'string' ? rx(r) : r).test(t)
  const get = (r: string) => rx(r).exec(t)
  const shade = SHADE[fold(`${i.from}|${i.name}`)] ?? SHADE[fold(i.name)]
  if (shade) { const { sigilo, night, says, keep, menor } = shade(t, b), was = keep ? passive(i, t, b, out, no) : out; return { ...out, slot: menor ? 'menor' : 'pasiva', state: was.state, traits: { ...was.traits, ...(sigilo && { sigilo }) }, night, says: keep && was.says ? `${was.says}. ${says}` : says } }
  if (i.passive) return passive(i, t, b, out, no)

  // Lo que depende de cosas que aquí no existen.
  if (has(/tus criaturas|criaturas no-muertas|tus invocaciones|sempitern|invocaciones en un mismo|compañero animal|guardian\b|autómata|transformarte|cebo/i)) return no('Necesita invocaciones o criaturas propias')
  if (!/^r[eé]quiem$/i.test(i.from) && has(/no consume carga|no consumen carga|recarga(?:r)? una carga|único hechizo|dos chispas|anulando su hechizo|dado y los efectos de la magia/i)) return no('Depende de los hechizos, que todavía no están en el códice')
  if (has(/soltar un objeto|duplica los bonos otorgados por un item|robas cualquier objeto|moverse de inmediato a la posición|bono que otorga tu equipo/i)) return no('Depende del equipo o de la escena')

  const s: Row = { name: i.name, hueco: '', cd: i.cd ?? 0, una: has(/(?:1|una) vez por combate/i), golpes: 0, stat: '', extra: '', objetivos: 1, tipos: [], pct: 0, al_impactar: [], propio: [], grupo: [], enemigos: [], alcanza: 1, cura: '', escudo: '', mayor: '', coste_pct: 0 }
  const sure = t.split(/(?<=[.:])\s+/).filter((x) => !/^si (?!impacta|acierta|afecta|el ataque impacta|queda|son impactados|marcas|se activa|tu |su |tiene)/i.test(x)).join(' ')
  const group = /aliad|equipo\b|grupo|escuadrón/i
  const plain = has(/sin (?:bonos|bonific|modific)/i) && !has(/lanza 3 flechas/i)
  const many = has(/en área|todos los (?:enemigos|rivales|objetivos|que estuvieran)|cada enemigo|múltiples enemigos|a los enemigos|los enemigos (?:afectados|encadenad)|contra los enemigos|enemigos con menor|todos los afectados/i) ? 99 : num(get('hasta (?:a )?«N» (?:objetivos|enemigos|jugadores)')?.[1], 1)
  let m: RegExpExecArray | null

  // --- Ataques -------------------------------------------------------------------------------
  const half = '(½|1/2|la mitad de)?'
  const combo = get(`(?:1d\\s*)?«S»(?: \\([^)]*\\))?\\s*\\+\\s*\\(?(?:1d)?\\(?\\s*${half}\\s*(?:de su dado de |estadística de )?«S»`)
  const single = get('(?:ataques? (?:regular |rápidos? |dirigido |independientes |de tipo |básicos? )*(?:de|usando|con)|ataca(?:s|r)? (?:de |como si fuera un arma |a un objetivo )*(?:con|usando)(?: libremente)?|golpes? (?:de|usando)|golpea el suelo usando tu escudo y|defender un ataque de|como si fuera un ataque de) (?:la |su |tu )?(?:estadística de |dado de )?(?:1d)?«S»')
  const strikes = get('(?:realizas?|lanza|lanzar|golpeas?[^.]*?|responder con|mediante|lanzar)\\s+«N»\\s+(?:ataques|golpes|cortes|veces)') ?? get('al objetivo «N» veces')
  const basic = has(/realizas? un ataque\b|realiza un ataque|puede usarse para atacar|lanza un ataque doble|realizar múltiples cortes|un mordisco|puede atacar hasta|dar una mordida|realizas? un torbellino|los atacas a la vez|puede realizar un ataque|pasa a golpearle|puedes contraatacarlo|contraataque hacia|lanza sus tentáculos|mueve hasta un objetivo/i)
  const next = has('(?:próxim[oa]|siguiente) (?:ataque|tirada|hechizo)|próximo ataque') && !combo
  const contest = get('se lanza usando (?:el dado de |la estadística de |la )?«S» y se defiende con «S»') ?? get('se lanza usando (?:el dado de |la estadística de |la )?«S»') ?? get('lanza un grito usando la «S»') ?? get('lanzas «S» contra la «S» del objetivo')
  const heals = get('lanzas 1d«S» \\+ 1d«S»\\. El resultado se convierte')
  const defends = i.action === 'Defensiva'
  const buffTurns = has('(?:durante|por|dura (?:un total de |hasta )?)\\s*(?:los (?:siguientes|próximos) )?«N» turnos')
  if (!heals && !contest && !defends) {
    if (combo && !has(/tiras un dado/i)) {
      s.golpes = num(strikes?.[1], 1); s.stat = stat(combo[1]); const o = stat(combo[3]); s.extra = die(b, o, combo[2] ? 0.5 : 1, plain || !!combo[2])
      if ((m = get('\\+ ?1d«S» ?\\+ ?(\\d*d\\d+)'))) s.extra = add(s.extra, m[2])
      if (!s.stat) s.golpes = 0
    } else if ((single || strikes || basic) && !(next && i.action === 'Menor') && !(has(/sus ataques de/i) && !basic)) {
      s.golpes = has(/ataque doble/i) ? 2 : num(strikes?.[1], 1); s.stat = stat((single ?? get('(?:usando tu dado|en su tirada|a su tirada) de «S»'))?.[1] ?? '')
    }
  }
  if (has(/lanza 3 flechas/i)) return no('Reacciona a los movimientos, que aquí casi no se dan')
  if (s.golpes) {
    s.objetivos = has(/a 1 solo objetivo|a un solo enemigo/i) ? 1 : many
    s.sin_bonos = plain && !has(/\(con bonos\)/i)
    if ((m = rx('(?:\\+|suma(?:ndo)?|hace) ?\\+?(\\d*dx?\\d*)\\b(?! hasta)').exec(sure)) && !combo) s.extra = fix(m[1])
    if (has(/por cada metro lejos/i)) s.extra = ''
    if (s.stat && (m = get('sumar \\+?½ de su dado de «S»'))) s.extra = die(b, stat(m[1]), 0.5, true)
    s.inesquivable = has(/no puede (?:bloquearse ni )?esquivar|imposible de esquivar|no esquivable|no podrá esquivar/i)
    if ((m = get('rango de hasta «N» metros'))) s.alcance = [0, num(m[1])]
    if ((m = get('solo puede usarse a «N» metros o más'))) s.alcance = [num(m[1]), 4]
    if (has(/ignora toda distancia/i)) s.alcance = [0, 10]
    if (has(/rango CaC|\bCaC\b/i) && !has(/ataques? a rango/i)) s.alcance = [0, 1]
    if ((m = get('(?:empuja|retroceder)[^.]*?«N» metros?'))) s.empuja = num(m[1])
    if (has(/totalidad del daño|todo el daño resultante|daño total se transfiere|misma cantidad de vida que el daño|todo daño infligido al objetivo se convierte/i)) { s.roba_pct = 100; s.roba_grupo = has(/curación a un aliado|HP para los aliados/i) }
    if ((m = get('inflige (?:solo )?(\\d+)% de daño'))) s.pct = +m[1]
    if ((m = get('un segundo enemigo'))) { s.objetivos = 2 }
    s.todos = has(/si ambos impactan/i)
  }
  // --- Tipos de daño --------------------------------------------------------------------------
  const kinds = kindsIn(t)
  const pick = has(/1d3\b|1d4\b/) && kinds.length > 2
  if (s.golpes) { s.tipos = pick ? kinds : kinds.filter((k) => k !== 'Sangrado' || kinds.length === 1).slice(0, 1); if (has(/si el objetivo está afectado por sangrado/i)) s.tipos = [] }

  // --- Estados que impone ---------------------------------------------------------------------
  const bad: Effect[] = []
  const part = (r: RegExp) => t.split(/(?<=[.:])\s+/).filter((x) => r.test(x)).join(' ')
  const stop = /aturd|stun|parali|(?:no (?:podrán?|puedan?|pueden?|le permitirá|les permitirá)|impid\w+|evita|incapacita\w*|imposibilitando|incapaz|sin poder)[^.]{0,60}(?:atacar|ataques?|acción regular|acciones ofensivas)|sujetarlo/i
  if (has(stop) && !has(/llegue a fallar|falla una tirada de constitución/i) && !has(/no podrá atacar a otro individuo/i) && !has(/no puedes atacar mientras/i)) {
    const x = part(stop)
    const near = rx('(?:stun\\w*|aturd\\w*|paraliz\\w*|no podrán? atacar|evita|empala al objetivo|sujetarlo|incapacita|acción regular)[^.]*?«N» ?turnos?').exec(x)
    const n = near ? num(near[1]) : rx('«N» turnos?').test(x) && !/siguiente turno|próximo turno/i.test(x) ? turns(x) : 1
    bad.push(STUN(n, { ...(/regulares ni menores/i.test(x) ? { sin_regular: true, sin_menor: true } : {}), ...(/moverse|acciones de movimiento|movilidad/i.test(x) ? { sin_alejar: true } : {}), ...(/ni defenderse/i.test(x) ? { sin_defensa: true } : {}) }))
  }
  if (has(/no (?:podrá|pueden|puede) (?:moverse|huir|utilizar alejarse)|impedirá moverse|incapacitados de utilizar alejar/i) && !bad.length) bad.push({ nombre: 'Retenido', turnos: turns(t), sin_alejar: true, sin_escapar: true, ...(has(/sigilo/i) && { sin_sigilo: true }) })
  if (has(/no podrá atacar a otro individuo|deberán atacarte a ti|centro de atención|no pueden concentrarse en tus/i)) bad.push({ nombre: 'Provocado', turnos: turns(t), obliga: 'yo' })
  if (has(/sangrado/i) && (kinds[0] !== 'Sangrado' || rx('sangrado (?:durante|dura) ').test(t))) { const x = rx('sangrado[^.]*?(?:durante|por|dura) «N» turnos').exec(t); if (!has(/si el objetivo está(?:ba)? (?:afectado por )?sangra/i)) bad.push(BLEED(num(x?.[1], 2))) }
  if (has(/pierde el 5% de la vida máxima, que es absorbido/i)) bad.push({ nombre: 'Empalado', turnos: turns(t), vida_pct: 5 })
  if ((m = get('(?:reduc\\w*|pierden|reciben|-)\\s*(?:un |su |la )*(?:Defensa|defensa del objetivo)[^.]*?en (\\d*d\\d+)')) || (m = get('reciben (?:un )?-(\\d*d\\d+) (?:a|de) Constitución'))) bad.push({ nombre: 'Defensa rota', turnos: turns(t), menos_defensa: add(m[1], scaled(t, b)) })
  if ((m = get('-?(\\d*d\\d+) (?:a|de) Constitución y Inteligencia'))) bad.push({ nombre: 'Aturdimiento sónico', turnos: turns(t), menos_ataque: m[1], con: 'Inteligencia' })
  if ((m = get('pierden -?(\\d*d\\d+) en sus ataques')) || (m = get('los enemigos -(\\d*d\\d+) en sus ataques/defensas'))) bad.push({ nombre: 'Debilitados', turnos: turns(t), menos_ataque: m[1], ...(/defensas/i.test(m[0]) ? { menos_defensa: m[1] } : {}) })
  if (has(/reducida su estadística de Constitución en -1\/4/i)) bad.push({ nombre: 'Desmoralizado', turnos: turns(t), stat_pct: 25, stat: 'Constitución' })
  if ((m = get('reducen su «S» un (\\d+)%'))) bad.push({ nombre: `Menos ${m[1]}`, turnos: turns(t), stat_pct: +m[2], stat: stat(m[1]) })
  if ((m = get('la Constitución del rival se reduce en (\\d+) puntos'))) bad.push({ nombre: 'Guardia rota', turnos: turns(t, 3), menos_defensa: String(Math.round((+m[1] * Math.max(1, s.golpes)) / 2)) })
  if (has(/toma 1d15 de la constitución/i)) { bad.push({ nombre: 'Drenado', turnos: 3, menos_defensa: '1d15' }); s.cura = '3d15'; s.solo = true }
  if (has(/tirar dos dados[^.]*resultado menor/i)) bad.push({ nombre: 'Confuso', turnos: turns(t), peor: true })
  if (has(/reduce las tiradas defensivas/i)) bad.push({ nombre: 'Embriagado', turnos: turns(t), defensa_pct: 18 })
  if (has(/próximo ataque que reciba[^.]*sacrificio|siguiente ataque realizado contra el mismo contará como un ataque de sacrificio/i)) bad.push({ nombre: 'Distraído', turnos: 2, vendido: true })
  if ((m = get('todo daño que él cause[^.]*reduce en (\\d+)%'))) bad.push({ nombre: 'Contenido', turnos: turns(t), dano_pct: -+m[1] })
  if (has(/ignora (?:un )?25% de su defensa/i)) bad.push({ nombre: 'Corte limpio', turnos: 1, defensa_pct: 25 })

  // --- Mejoras propias o del grupo --------------------------------------------------------------
  const good: Effect[] = []
  const n = has(/hasta final de combate|hasta el final del combate|hasta que sea destruida/i) ? 20 : next && !buffTurns ? 1 : turns(sure, has(/durante ese turno|en ese turno/i) ? 1 : 1)
  const con = (() => { const c = get('(?:ataques? de|tiradas? de|dado de|en su dado de|ataque de) (?:ataque de )?«S»'); return c ? stat(c[1]) : has(/ataques? de (?:tastahlik|fawdaa)|hechizo|ataque de magia/i) ? 'Arcano' : '' })()
  if (!s.golpes && !contest && !heals && !defends) {
    const up = rx('(?:\\+|gana[nr]?|obtienen?|suma[nr]?|adicional de|posee un|tendrá un)[^.]{0,28}?\\+?(\\d*dx?\\d*|\\+\\d+)(?= |\\.|,|$)[^.]*').exec(sure)
    const dice = up && /\d|dx|^d/.test(up[1]) ? fix(up[1]) : ''
    const forTeam = group.test(up?.[0] ?? '') || has(/a todos los aliados|marcas hasta tres aliados|tus aliados obtienen|todos los aliados ganan|a todos sus aliados|todo aliado que ataque/i)
    const list = forTeam ? s.grupo : good
    const base = { nombre: i.name, turnos: n, ...(!buffTurns && n < 9 ? { usos: 1, turnos: 2 } : {}), ...(con && !forTeam ? { con } : {}) }
    const e: Effect = { ...base }
    if (dice && !bad.some((x) => x.menos_ataque === dice || x.menos_defensa === dice)) { e.ataque = dice; if (/defensa/i.test(up![0]) || has(/ataque y defensa/i)) e.defensa = dice }
    if (has('\\+1/2 de (?:su|la) estadística de «S»|mitad de tu estadística de «S»')) { const x = get('\\+1/2 de (?:su|la) estadística de «S»') ?? get('mitad de tu estadística de «S»'); e.ataque = String(Math.floor(full(b, stat(x![1])) / 2)) }
    if ((m = get('suma 1d\\(½ «S»\\)'))) e.ataque = die(b, stat(m[1]), 0.5, true)
    if ((m = get('gana \\+(\\d+) en sus tiradas de «S» por cada (\\d+) puntos de «S»'))) { e.ataque = String(+m[1] * Math.floor((b.stats[stat(m[4])] ?? 0) / +m[3])); e.con = stat(m[2]) }
    if (has(/la fuerza se ve beneficiada por la constitución/i)) { e.ataque = String(Math.floor(full(b, 'Constitución') / 2)); delete e.con; }
    if ((m = get('suma su «S» como dado extra a todos sus aliados')) || (m = get('otorgándoles tu estadística de «S» como un dado adicional'))) { e.ataque = die(b, stat(m[1]), 1, true); if (/otorg/i.test(m[0])) e.defensa = e.ataque }
    if (has(/porcentaje de la estadística será utilizado como un bono fijo/i)) { e.ataque = String(Math.round(full(b, 'Carisma') * 0.3)) }
    if ((m = get('como bono un (\\d+)% de tu dado de «S»'))) return no('Pide varios turnos quieto para dar un bono al grupo')
    if ((m = get('(\\d+/\\d+) en un (\\d)/(\\d)')) || (m = get('(75% ->) (\\d+)()%')) || (m = get('del (75)% al (\\d+)()%'))) e.critico_pct = m[3] ? Math.round((100 * +m[2]) / +m[3]) : +m[2]
    if (has(/ignora bonos defensivos fijos/i)) e.ignora_fijos = true
    const less = get('(?:reduce(?:n|irá)?|reducción|menos de daño|resistencia|inmunidad)[^.]*?(\\d+)%') ?? get('(\\d+)% (?:de reducción|menos de daño|de resistencia|de inmunidad)')
    if (less && !bad.some((x) => x.dano_pct || x.stat_pct) && !has(/ataca a otro|probabilidad de crítico/i)) e.reduce_pct = +less[1]
    if (has(/daño entrante se reduce a la mitad/i)) e.reduce_pct = 50
    if ((m = get('reducción de daño de -(\\d*d\\d+)'))) { e.defensa = m[1]; delete e.ataque }
    if (has(/anula por completo el siguiente ataque/i)) { e.evita = true; e.turnos = 1; delete e.usos }
    if (has(/completamente invulnerable/i)) { e.reduce_pct = 90; e.turnos = 1; delete e.ataque }
    if ((m = get('regeneran (\\d*d\\d+) HP por turno'))) { e.cura = m[1]; delete e.ataque }
    if ((m = get('daño en área equivalente a tu «S» por turno'))) bad.push({ nombre: 'Enjambre', turnos: 1 + Math.floor((b.stats['Constitución'] ?? 0) / 20), dano: die(b, stat(m[1]), 1, true) })
    if (kinds.length && !bad.some((x) => x.nombre === 'Sangrando' && kinds.length === 1)) e.tipo = kinds[0]
    // Lo que solo se aplica a un objetivo marcado se trata como si pegara a ese objetivo: suele ser el que ataca.
    if (['ataque', 'defensa', 'critico_pct', 'reduce_pct', 'tipo', 'evita', 'cura', 'ignora_fijos'].some((k) => e[k])) {
      if (e.reduce_pct && !e.ataque) delete e.con
      if (forTeam || (has(/regeneran|crea un aura|todos los aliados|aliados dentro|tus aliados reciben/i) && !has(/^.{0,80}a ti y a/i))) s.grupo = [...s.grupo, { ...e, con: '' }]; else list.push(e)
    }
  }
  if (s.golpes && (m = rx('golpearle con un \\+(\\d*d\\d+) los siguientes «N» turnos').exec(t))) { s.extra = m[1]; s.propio.push({ nombre: i.name, turnos: num(m[2]), ataque: m[1] }) }
  if (s.golpes && (m = get('dando un bono[^.]*?(\\d*d\\d+) por cada impacto'))) { s.extra = ''; s.propio.push({ nombre: i.name, turnos: 3, ataque: '2d5' }) }
  if (s.golpes && (m = get('por cada enemigo impactado, obtienes \\+(\\d*d\\d+)'))) { s.extra = ''; s.propio.push({ nombre: i.name, turnos: 2, usos: 1, ataque: m[1] }) }
  if (has(/giro|girar como una pelota/i) && has(/pierde el bono/i)) s.sin_bonos = true

  // --- Curas, escudos y limpieza -----------------------------------------------------------------
  if (heals) { s.cura = add(die(b, stat(heals[1])), die(b, stat(heals[2]))); s.cura_grupo = true }
  if ((m = get('usando tu dado de «S»[^.]*sanas'))) { s.cura = die(b, stat(m[1]), 1, true); s.golpes = 0 }
  if ((m = get('sana al objetivo en (\\d*d\\d+)'))) s.cura = m[1]
  if ((m = get('transforma un porcentaje de la stat de «S» en regeneración'))) { s.cura = String(full(b, stat(m[1])) + (b.bonus[stat(m[1])] ?? 0)); s.solo = true; s.azar_pct = [0, 50, 75, 100] }
  if ((m = get('puede ser reanimado')) && (m = get('equivalentes a 1d«S»'))) s.cura = die(b, stat(m[1]))
  if ((m = get('sobrearmadura determinada por 1d«S»'))) { s.escudo = die(b, stat(m[1]), 1, true); s.escudo_grupo = has(/equipo|aliados/i) }
  if ((m = get('(\\d+)% de la «S» total del [^.]* como sobrearmadura'))) { s.escudo = String(Math.floor((full(b, stat(m[2])) * +m[1]) / 100)); s.escudo_grupo = true }
  if (has(/aumentar un 50% tu HP/i)) { s.vida_pct = 50; s.una = true; s.propio.push({ nombre: i.name, turnos: 99, stat_pct: 50, stat: 'Arcano' }); good.length = 0 }
  if (has(/sacrifica ¼ de tu HP/i)) { s.coste_pct = 25; s.propio = [{ nombre: i.name, turnos: 5, reduce_pct: 25 }]; good.length = 0 }
  else if ((m = get('sacrifica (\\d+(?:[.,]\\d+)?)% de (?:tu |su )?HP'))) s.coste_pct = +m[1].replace(',', '.')
  if (has(/purga|elimina (?:cualquier|automáticamente todos los|efectos de estado)/i) && !has(/bono activo/i)) s.limpia = true
  if (has(/regenera a su HP un 1d\(½ Constitución\)/i)) { /* la marca cura al impactar: lo cuenta el bono */ }

  if ((s.cura || s.limpia) && !s.cura_grupo && has(/a un aliado|de un aliado|sobre un aliado|al objetivo/i)) s.uno = true
  // --- Preparación, costes y requisitos ------------------------------------------------------------
  if (has(/no realiza(?:r)? ninguna otra acción/i)) { s.prepara = num(get('durante «N» turnos')?.[1], 2); s.en_el_aire = true; s.objetivos = 99; if ((m = get('ataque de «S» \\+ 1/2 «S»'))) { s.stat = stat(m[1]); s.extra = die(b, stat(m[2]), 0.5, true) } s.golpes = 1 }
  if (has(/escapará de combate temporalmente/i)) { s.prepara = 1; s.en_el_aire = true; s.stat = 'Fuerza'; s.extra = '1dx'; s.golpes = 1; s.propio = []; good.length = 0 }
  if (has(/acumulas el ataque durante 2 turnos/i)) s.prepara = 2
  if ((m = get('(?:si tu|mientras tengas más|mientras su|si su|si tienes mayor|si tiene mayor|solo si tu|solo aplica si el \\S+ posee mayor) «S»'))) s.mayor = stat(m[1])

  // --- Defensivas -------------------------------------------------------------------------------
  if (defends) {
    if (has(/recibir un ataque dirigido a un aliado|redirige daño dirigido a un aliado/i)) s.defensa = 'cubre'
    else if (has(/quedando con 1 HP/i)) s.defensa = 'aguanta'
    else if (has(/se refleja contra el agresor/i)) s.defensa = 'refleja'
    else if (has(/esquivar automáticamente|eludir cualquier ataque|interrumpes su acción/i)) { s.defensa = 'evita'; if (strikes && single) { s.golpes = num(strikes[1]); s.stat = stat(single[1]) } else bad.length = 0 }
    else if (!TUNE[fold(i.name)]) return no('Defensa especial que aún no se simula')
    if (s.defensa !== 'evita') bad.length = 0
  }

  // --- Cierre -----------------------------------------------------------------------------------
  if (contest) { s.tira = stat(contest[1]); s.contra = stat(contest[2] ?? '') || 'Constitución'; s.golpes = 0 }
  if (s.golpes) s.al_impactar = bad; else { s.enemigos = bad; s.alcanza = many }
  s.propio = [...s.propio, ...good]
  // Una acción menor que habla de «el próximo ataque» no pega: carga el siguiente golpe con sus efectos.
  if (i.action === 'Menor' && i.creature && !s.tira && (s.golpes || (bad.length && next))) {
    const own = s.propio[0] ?? { nombre: i.name, turnos: 2, usos: 1, con: s.stat || get('ataque de «S»')?.[1] && stat(get('ataque de «S»')![1]) || '' }
    s.propio = [{ ...own, aplica: bad }]; s.golpes = 0; s.stat = ''; s.extra = ''; s.al_impactar = []; s.enemigos = []
  }
  const why = TUNE[fold(`${i.from}|${i.name}`)]?.(s, t, b) ?? TUNE[fold(i.name)]?.(s, t, b)
  if (why) return no(why)
  const act = s.defensa ? 'defensiva' : fold(i.action ?? get('acci[oó]n (regular|menor|mayor|defensiva)')?.[1] ?? '')
  // Sin acción escrita se aplica la regla del documento de combate: el daño es Regular; mejoras y curas, Menor.
  s.hueco = act === 'mayor' ? 'regular' : act || (s.golpes || s.enemigos.length ? 'regular' : 'menor')
  if (!s.golpes && !s.enemigos.length && !s.propio.length && !s.grupo.length && !s.cura && !s.escudo && !s.defensa && !s.limpia && !s.otra && !s.vida_pct && !s.oculta) return no('No encuentro un efecto que se pueda simular')
  return { ...out, slot: s.hueco, skill: s, says: explain(s) }
}

const fix = (d: string) => /^\+?\d*d$/.test(d) ? `${parseInt(d) || 1}dx` : d.replace(/^\+/, '').replace(/^d/, '1d')
/** «aumenta en +1d3 por cada 10 puntos de Destreza». */
function scaled(t: string, b: Body) { const m = rx('aumenta en \\+(\\d*)d(\\d+) adicional por cada (\\d+) puntos de «S»').exec(t); const k = m ? Math.floor((b.stats[stat(m[4])] ?? 0) / +m[3]) : 0; return m && k ? `${k * (+m[1] || 1)}d${m[2]}` : '' }

/** Pasivas y rasgos que solo cambian cómo se esconde o cómo busca. `night` se suma de noche; `keep`: además hace lo que ya se leía. */
const SHADE: Record<string, (t: string, b: Body) => { sigilo?: Row; night?: Row; says: string; keep?: boolean; menor?: boolean }> = {
  'errante|pasiva de clase': () => ({ sigilo: { ventaja: 1 }, says: 'Tiene ventaja al esconderse' }),
  'errante|observador de rutas': () => ({ sigilo: { menor: true }, says: 'Se esconde con la acción menor, al acabar su turno' }),
  'errante|superviviente tactico': () => ({ sigilo: { sin_peso: true }, says: 'Su armadura pesada no le da desventaja al esconderse' }),
  'saboteador|pasiva de clase': () => ({ sigilo: { ve_destreza: true }, says: 'Busca a quien se esconde con Destreza si es mejor que su Inteligencia' }),
  'ladron|sigilo recurrente': () => ({ sigilo: { gratis: 5 }, says: 'Cada 5 veces que se esconde, la siguiente sale sola' }),
  'ilusionista|distorsion visual': () => ({ keep: true, sigilo: { oculto_dado: '1d10' }, says: 'Quien lo busca resta 1d10' }),
  'acechante': (t) => ({ sigilo: { entra: true, siempre: /sin importar el ambiente/i.test(t) }, says: `Puede esconderse${/sin importar el ambiente/i.test(t) ? ' en cualquier sitio' : ''}` }),
  'entre sombras': () => ({ sigilo: { entra: true }, night: { dif: 5, ventaja: 1 }, says: 'Puede esconderse. De noche, siempre con dificultad 5 y ventaja' }),
  'arma biologica': () => ({ sigilo: { tipo: 'Cortante' }, says: 'Sus golpes desde el sigilo hacen daño Cortante' }),
  'vision aerea': () => ({ sigilo: { ve_cerca: 3 }, says: 'Nadie puede esconderse a 3 metros o menos' }),
  'salto del nenufar': () => ({ keep: true, sigilo: { entra: true }, says: 'Puede esconderse' }),
  'ecolocalizacion depredadora': (_t, b) => ({ menor: true, sigilo: { ve_menor: 5, ve_bono: die(b, 'Inteligencia', 1, true) }, says: 'Busca a quien se esconde como acción menor y suma su dado de Inteligencia. Recarga de 5 turnos' }),
  'vuelo de sombras': () => ({ menor: true, sigilo: { entra: true, menor: true, recarga: 6, ventaja: 1, ve_menor: 6, ve_ventaja: 1 }, says: 'Se esconde y busca como acción menor, con ventaja. Recarga de 6 turnos cada cosa' }),
}
/** Habilidades cuya redacción pide una lectura propia. Devuelve texto si no se puede simular. */
const TUNE: Record<string, (s: Row, t: string, b: Body) => string | void> = {
  'presencia del adalid': (s) => { s.propio = []; s.grupo = [{ nombre: 'Presencia del Adalid', turnos: 99, defensa: '1d15' }]; s.marca = true; s.una = false; s.cd = 0 },
  'aura vital': (s) => { s.propio = []; s.enemigos = []; s.cura = ''; s.grupo = [{ nombre: 'Aura Vital', turnos: 4, reduce_pct: 25, cura_mas: '1d10' }] },
  'fuente de vida': (s) => { s.golpes = 0; s.propio = []; s.grupo = []; s.alcanza = 1; s.enemigos = [{ nombre: 'Fuente de Vida', turnos: 3, fuente: true }] },
  'catalizar': (s, _t, b) => { s.grupo = [{ nombre: 'Catalizar', turnos: 99, cura: `1d${5 + Math.floor((b.stats.Carisma ?? 0) / 10)}` }] },
  'coraza del mundo': (s, _t, b) => { s.escudo = String(Math.floor((full(b, 'Constitución') * 5) / 4)); s.solo = true },
  'ofidiana': (s) => { s.uno = true }, 'penitencia': (s) => { s.uno = true; s.limpia = true },
  'mantencion vital': (s) => { s.enemigos = [] },
  'requiem exaltado': (s) => { s.propio = [{ nombre: 'Invulnerable', turnos: 1, reduce_pct: 90 }]; s.grupo = [{ nombre: 'Réquiem Exaltado', turnos: 3, ataque: '1d10', defensa: '1d10' }]; s.coste_pct = 25 },
  'condenar': (s) => { s.enemigos = [STUN(1, { nombre: 'Encadenado' })]; s.alcanza = 99; s.mayor = 'Carisma'; s.propio = [] },
  'golpe de tharros': (s) => { s.enemigos = [STUN(1, { nombre: 'Apartado' })]; s.alcanza = 99; s.mayor = 'Constitución' },
  'guardia del guerrero': () => 'Deja de atacar para cubrir a todos: aún no se simula',
  'marejada': (s) => { s.alcanza = 99 }, 'agitacion': (s) => { s.mayor = 'Inteligencia' }, 'aura embriagante': (s) => { s.mayor = 'Fuerza' }, 'guerrero imponente': () => 'Pasiva que aún no se simula',
  'dominio del terreno': (s, _t, b) => { const d = `1d${Math.min(10, 5 + Math.floor((b.stats['Constitución'] ?? 0) / 10))}`; s.prepara = 2; s.alcanza = 99; s.enemigos = [{ nombre: 'Terreno hostil', turnos: 4, menos_ataque: '1d5', menos_defensa: '1d5' }]; s.grupo = [{ nombre: 'Terreno propio', turnos: 4, ataque: d, defensa: d }]; s.propio = [{ nombre: 'Quieto', turnos: 4, sin_alejar: true, sin_sigilo: true }] },
  'iniciado del acero': (s, _t, b) => { const k = b.kind; s.enemigos = []; s.propio = [{ nombre: 'Iniciado del Acero', turnos: 2, usos: 1, aplica: [k === 'Cortante' ? BLEED(2) : k === 'Contundente' ? STUN(2) : { nombre: 'Ruptura', turnos: 1, defensa_pct: 50 }] }] },
  'veterano del acero': (s) => { s.objetivos = 2; s.segundo_pct = 50; s.pct = 0 },
  'cataclismo mental': (s) => { s.enemigos = [STUN(1, { dano: '1d20' })]; s.alcanza = 1 },
  'puno suave': (s) => { s.enemigos = [{ nombre: 'Sin magia', turnos: 3, con: 'Arcano', dano_pct: -100 }] },
  'verso claro': (s, _t, b) => { s.tira = 'Carisma'; s.extra = die(b, 'Destreza', 1, true); s.golpes = 0 },
  'corte de marca': (s) => { s.hueco = 'defensiva'; s.defensa = 'castiga'; s.golpes = 1; s.objetivos = 1; s.inesquivable = true; s.tipos = ['Sangrado'] },
  'mano propia': (s) => { s.defensa = 'contraataca'; s.golpes = 1; s.stat = 'Destreza'; s.sin_defensa = true; s.tipos = ['Sangrado']; s.al_impactar = []; s.enemigos = [] },
  'errante|errante veterano': (s, _t, b) => { s.golpes = 1; s.stat = ''; s.extra = die(b, 'Inteligencia', 0.5, true); s.tipos = []; s.propio = []; s.grupo = []; s.no_rompe = true },
  'ladron|paso sombrio': (s) => { s.golpes = 0; s.propio = []; s.grupo = []; s.enemigos = []; s.oculta = 'total'; s.mayor = 'Destreza' },
  'asesino|paso de humo': (s) => { s.golpes = 0; s.propio = []; s.enemigos = []; s.al_impactar = []; s.oculta = 'tras_atacar'; s.mayor = 'Inteligencia' },
  'senuelo': (s) => { s.defensa = 'senuelo'; s.golpes = 0; s.propio = []; s.enemigos = [] },
  'asesino|tormenta de ejecucion': (s) => { s.golpes = 3; s.stat = ''; s.extra = ''; s.tipos = []; s.objetivos = 1; s.propio = []; s.al_impactar = []; s.pide_sigilo = true; s.se_defiende = true; s.si_sangra = '1d20' },
  'saboteador|contraesquema': () => 'Cancela un movimiento del rival: aún no se simula',
  'cortes multiples': () => 'Solo amplía un sangrado previo: aún no se simula',
  'paso en falso': () => 'Reacciona a los movimientos, que aquí casi no se dan', 'saqueo': (s) => { s.al_impactar = [] },
  'altar de sangre': (s) => { s.golpes = 1; s.tipos = []; s.propio = []; s.enemigos = []; s.al_impactar = [STUN(3, { nombre: 'Empalado', vida_pct: 5 })] },
  'marca de sangre': (s) => { s.golpes = 1; s.objetivos = 5; s.tipos = ['Sangrado']; s.propio = []; s.enemigos = []; s.al_impactar = [] },
  'frontera ancestral': (s) => { s.otra = true; s.propio = [] },
  'rueda de demolicion': (s, _t, b) => { s.enemigos = []; s.golpes = 0; s.propio = [{ nombre: 'Rueda de Demolición', turnos: 4, con: 'Fuerza', menos_ataque: String(b.bonus.Fuerza ?? 0), aplica: [STUN(2, { sin_alejar: true })] }] },
  'recuerdos dolorosos': (s) => { s.propio = [{ nombre: 'Recuerdos Dolorosos', turnos: 4, tipo: 'Sangrado' }]; s.hueco = 'menor' },
  'constriccion mortal': (s, t) => { const d = /(1d\d+) de daño/.exec(t)?.[1]; s.propio = [{ nombre: 'Constricción Mortal', turnos: 2, usos: 1, con: 'Destreza', aplica: [STUN(2, { nombre: 'Atrapado', sin_alejar: true, dano: d })] }] },
  'tentaculos parasitarios': (s) => { s.propio = [{ nombre: 'Tentáculos Parasitarios', turnos: 2, usos: 1, con: 'Destreza', aplica: [{ nombre: 'En pánico', turnos: 2, dano_pct: -25 }] }] },
  'telarana caza-gigantes': (s) => { s.golpes = 1; s.stat = 'Inteligencia'; s.extra = '1dx'; s.objetivos = 2; s.al_impactar = [STUN(1, { sin_alejar: true })]; s.enemigos = []; s.propio = []; s.tipos = [] },
}
function passive(i: Input, t: string, b: Body, out: Move, no: (w: string) => Move): Move {
  const get = (r: string) => rx(r).exec(t), has = (r: RegExp) => r.test(t)
  const trait = (traits: Row, says: string): Move => ({ ...out, slot: 'pasiva', traits, says })
  const state = (e: Row, says: string): Move => ({ ...out, slot: 'pasiva', state: { nombre: i.name, turnos: 9999, ...e }, says })
  let m: RegExpExecArray | null
  if (!i.creature && has(/adicional en todas las tiradas relacionadas con|toda acción que utilice|por cada \d+ puntos de [^.]*\+\d+ en tiradas de|equivalen a 6 HP|convierte sus instrumentos|al usar la defensa absoluta/i)) return { ...out, slot: 'pasiva', state: {}, says: 'Ya está contada en los dados de su hoja' }
  if ((m = get('cada 25% de (?:HP|daño)[^.]*?gana\\w* (?:un )?(\\+?\\d*d?\\d+) adicional'))) { const s = get('relacionadas con «S»'); return trait({ furia: fix(m[1]), furia_stat: s ? stat(s[1]) : '', furia_max: has(/acumulación máxima de 1d20/i) ? 2 : 0 }, `${fix(m[1])} más por cada 25 % de vida perdida${s ? `, con ${stat(s[1])}` : ''}`) }
  if (has(/menos del 50% de la vida máxima/i) && has(/1d\(Destreza\)/i)) return trait({ grito: true }, 'Con menos de la mitad de la vida, suma su dado de Destreza cuerpo a cuerpo')
  if (has(/doble ataque siempre/i)) return trait({ doble: 'Fuerza' }, 'Ataca dos veces cuerpo a cuerpo con Fuerza')
  if ((m = get('umbral (?:de )?crítico (?:en -\\d+% \\(75% -> |de 3/4 a )(\\d+)(?:%|/(\\d))'))) { const p = m[2] ? Math.round((100 * +m[1]) / +m[2]) : +m[1], s = get('ataques realizados con «S»'); return state({ critico_pct: p, con: s ? stat(s[1]) : '' }, `Es crítico al pasar del ${p} % del dado${s ? ` con ${stat(s[1])}` : ''}`) }
  if (has(/todo ataque crítico[^.]*provoca sangrado/i)) return trait({ critico_estado: BLEED(2) }, 'Sus críticos hacen sangrar')
  if ((m = get('crítica relacionada con Arcano, añade (\\d*d\\d+)'))) return trait({ critico_dado: m[1] }, `Sus críticos de Arcano suman ${m[1]}`)
  if ((m = get('se mantiene en 1 HP durante «N» turnos'))) return trait({ resiste: num(m[1]) }, `Al caer aguanta ${m[1]} turnos con 1 de vida`)
  if (has(/permanecer en pie un turno adicional/i)) return trait({ resiste: 1 }, 'Al caer aguanta un turno más')
  if (has(/mitad de tus puntos arcanos funcionan como sobrearmadura/i)) { const v = Math.floor(full(b, 'Arcano') / 2); return trait({ escudo: String(v) }, `Empieza con ${v} de sobrearmadura`) }
  if ((m = get('por cada ataque exitoso[^.]*?ganas (\\d*)d(\\d+) en defensa[^.]*?máximo de (\\d*)d(\\d+)'))) return trait({ racha_defensa: [`d${m[2]}`, Math.max(1, Math.round((+m[4] * (+m[3] || 1)) / +m[2]))] }, `Cada acierto le da 1d${m[2]} de defensa contra ese enemigo, hasta 1d${m[4]}`)
  if ((m = get('cada ataque acertado sobre el mismo objetivo, gana un \\d*d(\\d+)[^.]*?máximo de \\d*d(\\d+)'))) return trait({ racha_ataque: [`d${m[1]}`, Math.floor(+m[2] / +m[1])] }, `Cada acierto seguido suma 1d${m[1]}, hasta 1d${m[2]}`)
  if ((m = get('por cada ataque fallido contra ti, ganas \\d*d(\\d+)')) ) return trait({ racha_fallo: [`d${m[1]}`, 4] }, `Cada fallo en su contra le da 1d${m[1]}, hasta 1d12`)
  if (/^gracia vital$/i.test(i.name) && (m = get('obtiene (\\d*d\\d+) de Sobrearmadura'))) return trait({ escudo_cura: m[1] }, `Cada vez que cura a alguien le da ${m[1]} de sobrearmadura, si no tenía`)
  if ((m = get('menos del 50% de HP máximo, cura un \\+(\\d+)%'))) return trait({ cura_baja: +m[1] }, `Cura un ${m[1]} % más a quien está por debajo de la mitad`)
  if ((m = get('(\\d+)% de probabilidad de resistir efectos de estado'))) return trait({ resiste_pct: +m[1] }, `${m[1]} % de librarse de cada estado que le ponga un rival`)
  if ((m = get('(\\d+)% de probabilidad de realizar Daño Psíquico'))) return trait({ tipo_azar: ['Psíquico', +m[1]] }, `${m[1]} % de que su golpe haga daño Psíquico`)
  if ((m = get('por cada efecto de estado que apliques sobre un rival, ganas \\+1d(\\d+)[^]*?máximo de 1d(\\d+)'))) return trait({ marea: [`d${m[1]}`, Math.floor(+m[2] / +m[1])] }, `1d${m[1]} de ataque y defensa por cada estado que mantiene sobre ese rival, hasta 1d${m[2]}`)
  if ((m = get('enemigo marcado sin atacarlo, obtienes \\+1d(\\d+)[^]*?máximo de \\+?1d(\\d+)'))) return trait({ acecho: [`d${m[1]}`, Math.floor(+m[2] / +m[1])] }, `Marca a un enemigo: cada turno que pasa sin atacarlo suma 1d${m[1]} y 5 % más de crítico a su próximo golpe, hasta 1d${m[2]}`)
  if ((m = get('cada turno que no realizas acciones ofensivas, recuperas (\\d+) HP'))) return trait({ descanso: +m[1] }, `Recupera ${m[1]} de vida cada turno que no ataca`)
  if (has(/fuerza sea superior a la constitución del oponente[^]*ignora sobrearmaduras/i)) return trait({ ciclope: true }, 'Con más Fuerza que la Constitución del rival, salta su sobrearmadura y sus reducciones')
  if (has(/inmunidad total a daño mental y reducción de constitución/i)) return trait({ inmune: ['Psíquico', 'Constitución'] }, 'No le afectan los estados del daño Psíquico ni lo que baja su Constitución')
  if (has(/sumar su bono de inteligencia a la tirada de iniciativa/i)) return trait({ iniciativa: b.bonus['Inteligencia'] ?? 0 }, `+${b.bonus['Inteligencia'] ?? 0} a la iniciativa`)
  if (has(/ve reducida su fuerza en 1 punto por cada 2 puntos de diferencia/i)) return trait({ imponente: true }, 'Los enemigos con menos Fuerza pierden 1 por cada 2 de diferencia, hasta 10')
  if (has(/mientras el bardo esté recitando/i)) return no('Falta saber cuándo está recitando')
  if (has(/mientras pelee en una base aliada/i)) return no('Depende del lugar del combate')
  if ((m = get('al realizar un ataque exitoso, recupera (\\d*d\\d+) de vida'))) return trait({ cura_golpe: m[1] }, `Al acertar cura ${m[1]} al aliado peor parado`)
  if ((m = get('tras cada habilidad lanzada[^.]*restauran (\\d*d\\d+)'))) return trait({ cura_habilidad: m[1] }, `Sus habilidades regulares curan ${m[1]} a todos`)
  if ((m = get('que pierda vida, gana \\+(\\d*d\\d+) en su próxima defensa'))) return trait({ dolor: m[1] }, `Tras perder vida suma ${m[1]} a su próxima defensa`)
  if ((m = get('gana \\+1d(\\d+) de ataque contra un objetivo por cada metro lejos[^.]*?\\+1d(\\d+)'))) return trait({ metro: [`d${m[1]}`, Math.floor(+m[2] / +m[1])] }, `1d${m[1]} más por cada metro de distancia, hasta 1d${m[2]}`)
  if (has(/por cada enemigo afectad. por sangrando/i)) return trait({ sangre: 5 }, '+5 por cada enemigo que sangra, hasta +15')
  if ((m = get('ante cualquier daño mágico, ganas (\\d*d\\d+)'))) return trait({ contra_magia: m[1] }, `${m[1]} de defensa contra Arcano`)
  if ((m = get('ataque a distancia realizado contra ti, sufre un -(\\d*d\\d+)'))) return trait({ lejos: m[1] }, `Los ataques desde lejos pierden ${m[1]}`)
  if ((m = get('involucren «S» tendrán daño (\\S+)')) || (m = get('ataques de «S» son de un daño de tipo (\\S+)'))) { const k = kindsIn(m[2])[0]; if (k) return state({ tipo: k, con: stat(m[1]) }, `Su ${stat(m[1])} hace daño ${k}`) }
  if (has(/puede usar Destreza para ataques cuerpo a cuerpo/i)) return trait({ cac: true }, 'Usa Destreza también cuerpo a cuerpo')
  if ((m = get('herido con sangrado[^.]*recibe \\+(\\d+) de daño'))) return trait({ remate: +m[1] }, `+${m[1]} de daño contra quien sangra`)
  if (has(/inmunidad a efectos de estado físicos/i)) return trait({ inmune: ['todo'] }, 'No le afectan los estados')
  if (has(/inmunidad a envenenamiento/i)) return trait({ inmune: ['Tóxico'] }, 'No se envenena')
  if (!i.creature) return no(has(/invocaci|criatura invocada|guardian|no-muert|del bestiario|una bestia/i) ? 'Necesita invocaciones o criaturas propias' : has(/hechizo|magia|chispa|catalizador/i) ? 'Depende de los hechizos, que todavía no están en el códice' : 'Pasiva que aún no se simula')
  // --- Solo criaturas ---
  if ((m = get('otorga \\+(\\d*d\\d+) a sus ataques de «S»'))) return state({ ataque: m[1], con: stat(m[2]) }, `${m[1]} más en ${stat(m[2])}`)
  if (has(/sangrado/i) && has(/ataques CaC son de tipo/i)) return state({ tipo: 'Sangrado' }, 'Sus ataques cercanos hacen daño de Sangrado')
  if ((m = get('resulta en un (\\d+)(?:-10)?, (?:aplica )?parálisis'))) return trait({ descarga: +m[1] }, `Quien lo golpea de cerca queda paralizado si saca ${m[1]} o más en 1d10`)
  if ((m = get('reducci[oó]n de daño del (\\d+)%'))) return state({ reduce_pct: +m[1] }, `Recibe un ${m[1]} % menos de daño`)
  if (has(/hacen siempre -5 de daño/i)) return trait({ ante: { Cortante: -5, Perforante: -5, Contundente: 5 } }, 'Cortante y Perforante le hacen 5 menos; Contundente, 5 más')
  if ((m = get('cada «N» turnos los \\S+ regeneran (\\d+)'))) return trait({ cada: num(m[1]), regenera: +m[2] }, `Recupera ${m[2]} de vida cada ${m[1]} turnos`)
  if (has(/al recibir un ataque crítico, la bestia liberará/i)) return trait({ contraataca: true }, 'Si recibe un crítico responde con Arcano, hasta a dos enemigos')
  if (has(/ataque de sacrificio de los termiseks no tiene cd/i)) { const e = has(/1dx extra/i) ? '1dx' : '', k = get('daño (cortante) en todos sus ataques de «S»'); return { ...trait({ sacrificio_libre: true, sacrificio_extra: e }, `Usa el ataque de sacrificio sin recarga${e ? ' y con un dado extra' : ''}${k ? '; su Destreza hace daño Cortante' : ''}`), ...(k ? { state: { nombre: i.name, turnos: 9999, tipo: 'Cortante', con: stat(k[2]) } } : {}) } }
  if (has(/siempre inician primero|empezarán primero/i)) { const x = get('primer ataque será con un \\+(\\d*d\\d+) en «S»'); return { ...trait({ primero: true }, `Empieza primero${x ? ` y su primer ataque suma ${x[1]}` : ''}`), ...(x ? { state: { nombre: i.name, turnos: 9999, usos: 1, ataque: x[1], con: stat(x[2]) } } : {}) } }
  if ((m = get('ganará un \\+(\\d*)d(\\d+) de «S» por cada aliado'))) return trait({ companero: [`d${m[2]}`, 3] }, `1d${m[2]} más por cada compañero de su especie, hasta 1d12`)
  if (has(/acciones de movimiento son el doble/i)) return trait({ mueve: 2 }, 'Sus movimientos valen el doble')
  if (has(/ataques de tastahlik poseen un \+10/i)) return state({ ataque: '10', con: 'Arcano', tipo: 'Tóxico' }, 'Su Arcano suma 10 y hace daño Tóxico')
  if (has(/lance el hechizo fasad/i)) return state({ tipo: 'Tóxico', con: 'Arcano' }, 'Su Arcano hace daño Tóxico')
  return no(has(/territorio|DM puede/i) ? 'Lo decide el narrador (territorio o marca)' : 'Pasiva que no cambia el combate')
}

const FX = (e: Row): string => (e.usos ? 'en su próximo ataque, ' : '') + [e.sin_atacar && 'sin atacar', e.sin_regular && 'sin acción regular', e.sin_menor && 'sin acción menor', e.sin_alejar && 'sin alejarse', e.sin_sigilo && 'sin poder esconderse', e.sin_defensa && 'sin defenderse', e.vendido && 'el próximo golpe salta su defensa', e.peor && 'tira dos dados y se queda el peor',
  e.ataque && `+${e.ataque} de ataque${e.con ? ` con ${e.con}` : ''}`, e.defensa && `+${e.defensa} de defensa`, e.menos_ataque && `−${e.menos_ataque} de ataque`, e.menos_defensa && `−${e.menos_defensa} de defensa`, e.defensa_pct && `−${e.defensa_pct} % de defensa`, e.vida_pct && `pierde ${e.vida_pct} % de vida por turno`, e.stat_pct && `−${e.stat_pct} % de ${e.stat ?? 'todo'}`, e.reduce_pct && `recibe ${e.reduce_pct} % menos`, e.dano_pct && `hace ${-e.dano_pct} % menos de daño${e.con ? ` con ${e.con}` : ''}`, e.critico_pct && `crítico desde el ${e.critico_pct} %`, e.tipo && `daño ${e.tipo}`, e.cura && `cura ${e.cura} por turno`, e.cura_mas && `cada curación que recibe sube ${e.cura_mas}`, e.fuente && 'el daño que recibe cura a los aliados a 2 metros', e.ignora_reduccion && 'salta las reducciones de daño', e.area && 'alcanza a todos los que tenga a tiro', e.repite && 'repite el ataque si falla', e.evita && 'evita el próximo ataque', e.ignora_fijos && 'ignora bonos fijos de defensa', e.obliga && 'obligado a atacarle', e.dano && `pierde ${e.dano} de vida por turno`, e.aplica?.length && `si impacta: ${e.aplica.map(FX).join('; ')}`].filter(Boolean).join(', ') + (e.usos ? '' : e.turnos < 99 ? ` durante ${e.turnos} turno${e.turnos === 1 ? '' : 's'}` : '')
export function explain(s: Row): string {
  const dice = (x: string) => x.replace(/\b1dx/g, 'otro dado igual').replace(/1dConstitución\/3/g, 'un tercio del dado de Constitución de cada uno')
  const all = (l: Row[]) => l.map(FX).join('; ')
  const who = (k: number) => k > 9 ? ' a todos los enemigos' : k > 1 ? ` hasta a ${k} enemigos` : ''
  const p = [
    s.prepara && `Prepara ${s.prepara} turno${s.prepara > 1 ? 's' : ''}${s.en_el_aire ? ' sin que puedan alcanzarlo' : ''}`,
    s.defensa && ({ evita: 'Evita un ataque', refleja: 'Si se defiende del todo, devuelve el ataque', aguanta: 'Resiste un golpe mortal con 1 de vida', desvia: 'Desvía un golpe del bando a otro aliado o a sí mismo, a la mitad', anula: 'Un ataque a distancia contra el bando no hace daño', cubre: 'Recibe el golpe de un aliado', senuelo: 'Al salir del sigilo, evita el siguiente ataque que no sea en área', contraataca: 'Tras defender', castiga: 'Cuando un ataque no le hace daño' } as Row)[s.defensa],
    s.pide_sigilo && 'Solo desde el sigilo', s.oculta === 'total' && 'Se esconde 3 turnos sin tirada. Atacar no lo descubre y suma 1d10, pero después cuesta la mitad encontrarlo', s.oculta === 'tras_atacar' && 'Tras atacar se esconde sin tirada',
    s.golpes > 0 && `${s.golpes > 1 ? `${s.golpes} golpes` : s.defensa ? 'responde con un golpe' : 'Ataque'} ${s.stat ? `de ${s.stat}` : 'normal'}${s.extra ? ` + ${s.extra}` : ''}${s.sin_bonos ? ' sin bonos' : ''}${s.tipos.length > 1 ? `, tipo al azar (${s.tipos.join(', ')})` : s.tipos[0] ? `, daño ${s.tipos[0]}` : ''}${who(s.objetivos)}`,
    s.no_rompe && 'no lo saca del sigilo', s.se_defiende && 'el rival se defiende de cada golpe', s.si_sangra && `+${s.si_sangra} contra quien sangra`,
    s.roba_pct && `cura el daño hecho${s.roba_grupo ? ' a un aliado' : ''}`,
    s.al_impactar.length && `${s.todos ? 'si aciertan todos' : 'si impacta'}: ${all(s.al_impactar)}`,
    s.tira && `Tira ${s.tira} contra ${s.contra}`,
    s.enemigos.length && `${who(s.alcanza).replace(/^ (hasta )?a /, '$1').replace(/^./, (c) => c.toUpperCase()) || 'Un enemigo'}: ${all(s.enemigos)}`,
    s.propio.length && `Sobre sí: ${all(s.propio)}`, s.otra && 'Hace otra acción regular este turno', s.grupo.length && `${s.uno ? (s.otro ? 'Otro aliado' : 'Un aliado o él mismo') : 'Todo el grupo'}: ${all(s.grupo)}${s.marca ? ' contra el enemigo marcado' : ''}`,
    s.cura && `Cura ${s.cura}${s.azar_pct ? `, y a suertes el ${s.azar_pct.join(', ')} %,` : ''}${s.cura_grupo ? ' a todos' : s.solo ? ' a sí mismo' : ' a quien más lo necesita'}`, s.escudo && `Sobrearmadura de ${s.escudo}${s.escudo_grupo ? ' para todos' : s.uno ? ' para un aliado o él mismo' : ''}`, s.limpia && `quita estados negativos${s.uno ? ' a un aliado o a sí mismo' : s.solo ? '' : ' a todos'}`, s.limpia_dano && 'quita a todos lo que hace daño cada turno',
    s.manda && 'otro aliado ataca en el acto', s.enfria && `quita ${s.enfria} turno a la recarga de un aliado`, s.alarga && `alarga ${s.alarga} turno una mejora`, s.revive_pct && `levanta a un caído con el ${s.revive_pct} % de su vida`, s.vida_pct && `gana un ${s.vida_pct} % de vida máxima`,
    s.empuja && `empuja ${s.empuja} m`, s.coste_pct && `cuesta ${s.coste_pct} % de vida`, s.mayor && `exige más ${s.mayor} que el rival`,
  ].filter(Boolean).map((x) => String(x).replace(/^./, (c) => c.toUpperCase())).join('. ')
  return `${dice(p)}.${s.una ? ' Una vez por combate.' : s.cd ? ` Recarga de ${s.cd} turnos.` : ''}`
}

/** «3d25 + 15» → 3 dados de 25 caras y +15 fijo. */
export function creature(f: Beast, name: string, perPoint: number) {
  const b: Body = { stats: Object.fromEntries(STATS.map((s) => [s, 1])), bonus: {}, count: {} }, own: string[] = []
  for (const [k, v] of f.dice) { const s = stat(k), m = /(\d*)d(\d+)\s*(?:\+\s*(\d+))?/.exec(v); if (!s || !m) continue; b.stats[s] = +m[2]; b.count[s] = +m[1] || 1; b.bonus[s] = +(m[3] ?? 0); own.push(s) }
  const hp = (full(b, 'Constitución') + (b.bonus['Constitución'] ?? 0)) * perPoint
  const ataques: Strike[] = own.filter((s) => s !== 'Constitución').map((s) => ({ name: s, stat: s, extra: '', kind: 'Normal' }))
  return { fighter: { name, ...b, hp, hp_max: hp, anomalous: true } as Row, ataques, moves: f.skills.filter((s) => s.name).map((s, k) => readWritten(s, k, b, name)) }
}
function readWritten(s: Written, k: number, b: Body, from: string): Move {
  const all = [...s.lines, ...s.meta.map((x) => x.replace('Recarga', 'CD'))].join('\n')
  const cd = /CD:?\s*(\d+)/i.exec(all), act = /acci[oó]n (regular|menor|mayor|defensiva)/i.exec(all)
  const passive = s.meta.some((x) => /^pasiva/i.test(x)) || (!cd && !act)
  return read({ id: `${k}`, name: s.name, from, text: all.replace(/CD:?\s*\d+ *turnos\.?/gi, '').replace(/\|/g, ''), action: act ? act[1][0].toUpperCase() + act[1].slice(1).toLowerCase() : null, cd: cd ? +cd[1] : null, passive, creature: true }, b)
}
/** Habilidades y pasivas que un personaje tiene en su hoja. */
export const classMoves = (owned: Row[], b: Body): Move[] => owned.filter((t) => t.kind !== 'bono').map((t) => read({ id: t.id, name: t.name, from: t.class_name, text: String(t.body).split('\n').map((l) => /^acci[oó]n (?:regular|menor|mayor|defensiva)|^CD\b/i.test(l.trim()) ? (/por combate/i.test(l) ? 'Una vez por combate' : '') : l).join('\n'), action: t.action, cd: t.cooldown ?? +(/acci[oó]n \p{L}+[^\n|]*\|\s*(\d+) turnos/iu.exec(t.body)?.[1] ?? 0), passive: !t.action && t.cooldown == null }, b))

/* ---------- Réquiems, genética y equipo ---------- */
/** Qué hace cada nota del documento de magia. */
const NOTES: Record<string, (s: Row, b: Body, n: number, name: string) => void> = {
  vraek: (s, _b, _n, nombre) => { s.propio = [{ nombre, turnos: 2, usos: 1, area: true }] },
  syrel: (s, b, turnos, nombre) => { s.grupo = [{ nombre, turnos, ataque: die(b, 'Carisma', 1, true) }] },
  tempo: (s) => { s.manda = true }, elyra: (s) => { s.manda = true },
  korv: (s, _b, _n, nombre) => { s.uno = true; s.grupo = [{ nombre, turnos: 2, usos: 1, ignora_reduccion: true }] },
  crescendo: (s, b, turnos, nombre) => { s.uno = true; s.grupo = [{ nombre, turnos, ataque: `${Math.min(4, 1 + Math.floor(((b.stats.Carisma ?? 0) + (b.bonus.Carisma ?? 0)) / 15))}d5` }] },
  dreval: (s, b, _n, nombre) => { s.propio = [{ nombre, turnos: 2, usos: 1, con: 'Carisma', ataque: die(b, 'Carisma', 1, true) }] },
  muroth: (s, b, turnos, nombre) => { s.grupo = [{ nombre, turnos, defensa: die(b, 'Carisma', 0.5, true) }] },
  sythar: (s, _b, turnos, nombre) => { s.grupo = [{ nombre, turnos, reduce_pct: 50 }]; s.limpia_dano = true },
  tholn: (s) => { s.defensa = 'anula' }, thaen: (s) => { s.defensa = 'desvia' },
  karvos: (s, _b, turnos, nombre) => { s.uno = true; s.grupo = [{ nombre, turnos, reduce_pct: 25 }] },
  vaelor: (s, _b, turnos, nombre) => { s.grupo = [{ nombre, turnos, defensa: '1dConstitución/3' }] },
  solven: (s, _b, _n, nombre) => { s.grupo = [{ nombre, turnos: 1, repite: true }] },
  lumera: (s) => { s.enfria = 1 }, seraeth: (s) => { s.revive_pct = 25 },
  velune: (s, b) => { s.cura = die(b, 'Carisma', 1, true); s.cura_grupo = true; s.alarga = 1 },
  norei: (s) => { s.limpia = true; s.cerca = 2 },
  miren: (s, b, turnos, nombre) => { s.uno = true; s.grupo = [{ nombre, turnos, cura: halved(b) }] },
  auryl: (s, b) => { s.uno = true; s.escudo = String(full(b, 'Carisma')) },
  lenia: (s, b) => { s.uno = true; s.cura = halved(b) },
  zhakor: (s, _b, _n, nombre) => { s.tira = 'Carisma'; s.contra = 'Constitución'; s.enemigos = [STUN(1, { nombre, sin_regular: true, sin_menor: true })] },
  carcofonia: (s, _b, turnos, nombre) => { s.alcanza = 99; s.enemigos = [{ nombre, turnos, stat_pct: 25 }] },
  'dal segno': (s, _b, turnos, nombre) => { s.enemigos = [{ nombre, turnos, con: 'Arcano', dano_pct: -100 }] },
  morvek: (s, _b, turnos, nombre) => { s.enemigos = [{ nombre, turnos, sin_menor: true }] },
  brakk: (s, _b, turnos, nombre) => { s.enemigos = [{ nombre, turnos, stat_pct: 33, stat: 'Constitución' }] },
  zhul: (s, _b, turnos, nombre) => { s.enemigos = [{ nombre, turnos, defensa_pct: 25 }] },
}
/** «1d(CHA)/2»: la mitad del dado y de su bono fijo. */
const halved = (b: Body) => add(die(b, 'Carisma', 0.5, true), Math.floor((b.bonus.Carisma ?? 0) / 2) > 0 && String(Math.floor(b.bonus.Carisma / 2)))
const blank = (name: string): Row => ({ name, hueco: 'regular', cd: 0, una: false, golpes: 0, stat: '', extra: '', objetivos: 1, tipos: [], pct: 0, al_impactar: [], propio: [], grupo: [], enemigos: [], alcanza: 1, cura: '', escudo: '', mayor: '', coste_pct: 0 })

/** Réquiems, escaramuzas y magias que el personaje ha obtenido. Los que no lleva preparados empiezan sin marcar. */
export function powerMoves(powers: Row[], b: Body): Move[] {
  return powers.filter((p) => p.kind !== 'objeto').map((p): Move => {
    const facts = (p.facts ?? []) as [string, string][], fact = (k: string) => facts.find(([n]) => fold(n) === k)?.[1] ?? ''
    const requiem = p.kind === 'requiem', from = requiem ? 'Réquiem' : p.kind === 'escaramuza' ? 'Escaramuza' : p.kind === 'magia' ? 'Magia' : 'Poder'
    const text = fact('efecto') || String(p.text ?? ''), cd = fact('recarga'), act = fold(fact('accion')), out: Move = { id: p.id, name: p.name, from, text, slot: '', says: '', idle: !p.on }
    const no = (why: string): Move => ({ ...out, why, says: why })
    if (p.kind === 'magia') return no('Los hechizos todavía no están en el códice')
    if (p.kind === 'escaramuza') return no('Las escaramuzas reaccionan a lo que hacen los demás y aún no se simulan')
    const note = requiem ? NOTES[fold(p.name)] : undefined
    if (requiem && fold(p.name) === 'aeris') return { ...out, slot: 'pasiva', traits: { iniciativa_grupo: 3 }, says: 'Todo el grupo suma 3 a la iniciativa' }
    if (requiem && /desaf[ií]o/i.test(text) && !note) return no('Solo ayuda en tiradas de desafío')
    if (!note) { const m = read({ id: p.id, name: p.name, from, text, action: act ? act[0].toUpperCase() + act.slice(1) : null, cd: +(/\d+/.exec(cd)?.[0] ?? 0) }, b); return { ...m, idle: !p.on } }
    const s = blank(p.name)
    s.una = /por combate/i.test(cd); s.cd = s.una ? 0 : +(/\d+/.exec(cd)?.[0] ?? 0)
    if (act) s.hueco = act
    note(s, b, +(/(\d+) turno/i.exec(fact('duracion'))?.[1] ?? 1), p.name)
    return { ...out, slot: s.hueco, skill: s, says: explain(s) }
  })
}
/** Genes con efecto en combate. Los que solo cambian estadísticas ya están en la hoja. */
export const geneMoves = (genes: Row[]): Move[] => genes.filter((g) => !Object.keys(g.bonuses ?? {}).length).map((g, i): Move => {
  const text = String(g.effect ?? ''), out = { id: `gen-${i}`, name: g.name, from: 'Genética', text, slot: 'pasiva' }
  if (/recuperar instant[aá]neamente la mitad de su vida/i.test(text)) return { ...out, traits: { corazon_pct: 50 }, says: 'La primera vez que cae vuelve con la mitad de su vida' }
  if (/detectar[^]*sigilo/i.test(text) && /\+2/.test(text)) return { ...out, traits: { sigilo: { ve_gen: 2 } }, says: '+2 al buscar a quien se esconde' }
  if (/detectará cualquier[^]*sigilo/i.test(text)) return { ...out, slot: 'regular', traits: { sigilo: { eco: 3 } }, says: 'Descubre a todos los escondidos a 2 metros o menos, hasta 3 veces' }
  const why = /desaf[ií]o/i.test(text) ? 'Solo cambia las tiradas de desafío' : 'Gen que aún no se simula'
  return { ...out, why, says: why }
})
/** Minerales puestos con un efecto propio del combate. `counted` dice cuáles ya suma la hoja. */
export const gearMoves = (gear: Row[], counted: (text: string, kind: string) => boolean): Move[] => gear.filter((g) => g.on).flatMap((g) => ((g.minerals ?? []) as Row[]).filter((x) => x.text && (!counted(x.text, g.kind) || /sigilo/i.test(x.text))).map((x, i): Move => {
  const text = String(x.text), out = { id: `${g.id}-${i}`, name: x.name, from: g.name, text, slot: 'pasiva' }
  let m: RegExpExecArray | null
  if ((m = /al sanar a alguien, el usuario recibe \+(\d*d\d+)/i.exec(text))) return { ...out, traits: { cura_propia: m[1] }, says: `Al curar a otro recupera ${m[1]}, una vez por turno` }
  if ((m = /\+?1d(\d+) a las tiradas del usuario por cada enemigo derrotado[^]*?1d(\d+)/i.exec(text))) return { ...out, traits: { botin: [`d${m[1]}`, Math.floor(+m[2] / +m[1])] }, says: `1d${m[1]} más por cada enemigo derrotado, hasta 1d${m[2]}` }
  const dark = (says: string, sigilo?: Row, night?: Row): Move => ({ ...out, ...(sigilo && { traits: { sigilo } }), night, says })
  const plus = (d: string): Row => /d/.test(d) ? { bono: d } : { mas: +d }
  if ((m = /\+(\d*d?\d+) (?:a los ataques de|al salir de(?:l)?) sigilo/i.exec(text))) return dark(`+${m[1]} al golpear desde el sigilo`, { golpe: m[1] })
  if ((m = /en sigilo, recuperas (\d+)/i.exec(text))) return dark(`Escondido recupera ${m[1]} de vida por turno`, { cura: +m[1] })
  if ((m = /CD necesaria para detectarte/i.exec(text))) return dark('Cuesta 1 más encontrarlo', { oculto: 1 })
  if ((m = /restas -?(\d+) a las tiradas de sigilo/i.exec(text))) return dark(`−${m[1]} al esconderse`, { mas: -m[1] })
  if ((m = /\+(\d*d?\d+) a las tiradas (?:de|para entrar en) sigilo/i.exec(text))) return /noche/i.test(text) ? dark(`De noche, +${m[1]} al esconderse`, undefined, plus(m[1])) : dark(`+${m[1]} al esconderse`, plus(m[1]))
  if (/en sigilo a 3 metros o menos[^]*detectados autom/i.test(text)) return dark('Nadie puede esconderse a 3 metros o menos', { ve_cerca: 3 })
  if (/desde sigilo contra ti pierden/i.test(text)) return dark('Los golpes desde el sigilo contra él se defienden como cualquiera', { centinela: true })
  if (/destreza a las acciones de detectar sigilo/i.test(text)) return dark('Suma su dado de Destreza al buscar a quien se esconde', { ve_bono: '1dDestreza' })
  const why = 'Mineral que aún no se simula'
  return { ...out, why, says: why }
}))
/** Lo que da la raza al esconderse o al buscar. */
export function raceMoves(race: string): Move[] {
  const f = fold(race), one = (name: string, text: string, says: string, more: Partial<Move>): Move[] => [{ id: 'raza', name, from: 'Raza', text, slot: 'pasiva', says, ...more }]
  if (/elfos? lunar/.test(f)) return one('Hijos de la Luna', 'Ventaja en Detectar Sigilo a oscuras o de noche.', 'De noche tiene ventaja al buscar a quien se esconde', { night: { ve_ventaja: 1 } })
  if (/^elfos?$/.test(f)) return one('Cuerpo Ágil', 'Esquivar, Detectar Sigilo y Entrar en Sigilo obtienen +1d2.', '+1d2 al esconderse y al buscar. Al esquivar aún no se cuenta', { traits: { sigilo: { bono: '1d2', ve_bono: '1d2' } } })
  if (/asmana/.test(f)) return one('Diseño Celeste', '+2 al usar Detectar Sigilo.', '+2 al buscar a quien se esconde', { traits: { sigilo: { ve_raza: 2 } } })
  if (/kionomo/.test(f)) return one('Utileros y furtivos', 'Reduce en -1 el CD para entrar en sigilo.', 'Espera un turno menos para volver a esconderse', { traits: { sigilo: { espera: -1 } } })
  if (/arachna/.test(f)) return one('Visión nocturna', 'Una de las tres opciones al inicio del combate: sumar su dado de Arcano a Detectar Sigilo.', 'Si la elige al empezar, suma su dado de Arcano al buscar a quien se esconde', { idle: true, traits: { sigilo: { ve_bono: '1dArcano' } } })
  return []
}
/** Lo que su armadura y sus escudos dicen del sigilo. */
export function burden(gear: Row[]): { why?: string; heavy: boolean } {
  const on = gear.filter((g) => g.on), is = (t: string) => on.some((g) => g.type === t)
  const two = on.some((g) => g.kind === 'arma' && handsOf(g as Gear) === 2)
  return { why: is('pesada-fue') ? 'Su armadura pesada no permite el sigilo' : is('escudo-grande') ? 'Su escudo grande no permite el sigilo' : is('escudo') && two ? 'Con un escudo y un arma a dos manos no puede usar el sigilo' : undefined, heavy: is('pesada-car') }
}
/** La acción común de esconderse. */
export const hideMove = (idle = false, heavy = false): Move => ({ id: 'sigilo', name: 'Entrar en Sigilo', from: 'Acción común', text: '', slot: 'regular', idle, traits: { sigilo: { entra: true, ...(heavy && { peso: true }) } }, says: `Tira 1d20 con Inteligencia contra el escondite${heavy ? ', con desventaja por su armadura' : ''}. Escondido solo le llegan los ataques en área, y su siguiente golpe salta la defensa y no se puede esquivar` })
/** Todo lo que un personaje lleva al combate. */
export const heroMoves = (v: Row, b: Body, counted: (text: string, kind: string) => boolean, race = ''): Move[] => {
  const list = (x: unknown): Row[] => typeof x === 'string' ? JSON.parse(x || '[]') : Array.isArray(x) ? x : []
  const gear = list(v.sheet.gear_json), { why, heavy } = burden(gear)
  const all = [hideMove(false, heavy), ...raceMoves(race), ...powerMoves(list(v.sheet.powers_json), b), ...classMoves(v.owned, b), ...geneMoves(list(v.sheet.genes_json)), ...gearMoves(gear, counted)]
  return why ? all.map((m) => m.id === 'sigilo' || m.skill?.oculta || m.skill?.pide_sigilo ? { ...m, why, says: why } : m) : all
}
/** Junta lo que está en juego en la forma que espera el núcleo. */
export function gather(on: Move[], night = false) {
  const rasgos: Row = {}, estados: Effect[] = [], sigilo: Row = {}
  const mix = (x: Row | undefined) => { for (const [k, v] of Object.entries(x ?? {}) as [string, any][]) sigilo[k] = k === 've_cerca' ? Math.max(sigilo[k] ?? 0, v) : k === 'tipo' || typeof v === 'boolean' ? v : typeof v === 'number' ? (sigilo[k] ?? 0) + v : [sigilo[k], v].filter(Boolean).join('+') }
  for (const m of on) {
    for (const [k, v] of Object.entries(m.traits ?? {})) if (k === 'sigilo') mix(v); else rasgos[k] = k === 'furia' && rasgos.furia ? `${rasgos.furia}+${v}` : k === 'reduce' || k.startsWith('iniciativa') ? (rasgos[k] ?? 0) + (v as number) : k === 'inmune' ? [...(rasgos.inmune ?? []), ...(v as string[])] : v
    if (night) mix(m.night)
    if (m.state && Object.keys(m.state).length) estados.push(m.state as Effect)
  }
  // El +2 del gen no se acumula con el de la raza. La armadura pesada resta, salvo a quien sabe llevarla.
  const { peso, sin_peso, ve_gen, ve_raza, ...s } = sigilo
  if (peso && !sin_peso) s.ventaja = (s.ventaja ?? 0) - 1
  if (ve_gen || ve_raza) s.ve_mas = (s.ve_mas ?? 0) + Math.max(ve_gen ?? 0, ve_raza ?? 0)
  return { habilidades: on.flatMap((m) => m.skill ? [m.skill] : []), rasgos: Object.keys(s).length ? { ...rasgos, sigilo: s } : rasgos, estados }
}
