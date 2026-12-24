// Lo que da al combate todo lo que no es una habilidad de clase: raza, genética, minerales, escaramuzas, flechas y comida.
import type { Row } from './api'
import { fold } from './codice'
import type { Body, Effect, Move } from './laboratorio'

type Part = Pick<Move, 'traits' | 'skill' | 'when' | 'idle'> & { says: string }
type Any = Record<string, unknown>
const blank = (name: string, x: Row = {}): Row => ({ name, hueco: 'regular', cd: 0, una: false, golpes: 0, stat: '', extra: '', objetivos: 1, tipos: [], pct: 0, al_impactar: [], propio: [], grupo: [], enemigos: [], alcanza: 1, cura: '', escudo: '', mayor: '', coste_pct: 0, ...x })
const e = (nombre: string, turnos: number, x: Any = {}): Effect => ({ nombre, turnos, ...x })
const next = (nombre: string, dado: string) => e(nombre, 2, { usos: 1, ataque: dado })
const guard = (nombre: string, dado: string) => e(nombre, 2, { guardias: 1, defensa: dado })
const POISON = e('Envenenado', 2, { dano: '1' }), BURN = e('Quemadura', 2, { dano: '1' })

/* ---------- Minerales ---------- */
/** Cuándo cuenta: lo que dice la frase, en condiciones del núcleo. */
const WHEN: [RegExp, Any, string][] = [
  [/debajo del 25%/, { si: 'vida_bajo', n: 25 }, 'con menos del 25 % de vida'],
  [/(?:debajo|menos) de la mitad(?! de su)/, { si: 'vida_bajo', n: 50 }, 'con menos de la mitad de la vida'],
  [/encima del (\d+)%/, { si: 'vida_sobre', n: 75 }, 'con más del 75 % de vida'],
  [/vida completa/, { si: 'vida_llena' }, 'con la vida completa'],
  [/mas vida maxima que tu/, { si: 'rival_mas_vida' }, 'contra quien tiene más vida máxima'],
  [/no te ataco en el turno anterior/, { si: 'rival_manso' }, 'contra quien no lo atacó en su último turno'],
  [/te moviste al menos (\d+) metros/, { si: 'movido', n: 2 }, 'si se movió 2 metros o más'],
  [/cada turno consecutivo que no te muevas/, { si: 'quieto', max: 3 }, 'por cada turno seguido sin moverse, hasta 3'],
  [/si no te moviste/, { si: 'quieto' }, 'si no se movió'], [/si te moviste/, { si: 'movido', n: 1 }, 'si se movió'],
  [/reduzca su movilidad|objetivo ya tenia uno/, { si: 'rival_lento' }, 'contra quien tiene la movilidad reducida'],
  [/algun efecto de estado activo/, { si: 'rival_estado' }, 'contra quien lleva algún estado'],
  [/enemigos envenenados/, { si: 'rival_veneno' }, 'contra envenenados'],
  [/rival no tiene aliados a 2 metros/, { si: 'rival_solo' }, 'contra quien está solo'],
  [/turno anterior (?:no atacaste|solo defendiste)/, { si: 'sin_atacar' }, 'tras un turno sin atacar'],
  [/humanoides/, { si: 'persona' }, 'contra personas'], [/bestias/, { si: 'bestia' }, 'contra criaturas'],
  [/por cada aliado a 2 metros/, { si: 'aliados', n: 2 }, 'por cada aliado a 2 metros'],
  [/3 o mas aliados a 3 metros/, { si: 'aliados', n: 3, min: 3 }, 'con tres aliados cerca'], [/2 o mas aliados a 2 metros/, { si: 'aliados', n: 2, min: 2 }, 'con dos aliados cerca'],
  [/tienes un aliado a 2 metros|a 2 metros o menos de un aliado/, { si: 'aliados', n: 2, min: 1 }, 'con un aliado cerca'],
  [/primera vez que ataques a un enemigo/, { si: 'rival_nuevo' }, 'la primera vez que ataca a cada enemigo'],
  [/primer ataque de cada combate|primer ataque a distancia/, { si: 'primera', una: true }, 'en su primer ataque'], [/primera defensa de cada combate/, { si: 'primera', una: true }, 'en su primera defensa'],
  [/fallas un ataque, tu siguiente ataque contra el mismo/, { si: 'tras_fallar' }, 'contra quien acaba de fallar'],
  [/a mas de 4 metros/, { si: 'lejos', n: 5 }, 'a más de 4 metros'], [/a 2 metros o mas|ataques a distancia|ataque a distancia/, { si: 'lejos', n: 2 }, 'a 2 metros o más'],
  [/cada 5 puntos de vida que te falten/, { si: 'vida_falta', n: 5, max: 3 }, 'por cada 5 de vida que le falten, hasta 3'],
  [/cada 5 puntos de dano recibidos/, { si: 'dano', n: 5, max: 3 }, 'por cada 5 de daño recibido, hasta 3'],
  [/no hayas recibido dano/, { si: 'intacto' }, 'mientras no reciba daño'],
  [/aliado cae derrotado/, { si: 'caidos', max: 2 }, 'por cada aliado caído, hasta 2'], [/ultimo aliado en pie/, { si: 'ultimo' }, 'si es el último en pie'],
  [/solo hay un enemigo/, { si: 'unico_rival' }, 'contra un único enemigo'], [/2 primeros turnos/, { si: 'turno', n: 2 }, 'en sus dos primeros turnos'],
  [/ataque consecutivo contra el mismo objetivo/, { si: 'seguidos', max: 4 }, 'por cada ataque seguido al mismo, hasta 4'], [/2 enemigos distintos en turnos consecutivos/, { si: 'cambio' }, 'al cambiar de objetivo'],
  [/prioridad sobre otro aliado/, { si: 'rival_ocupado' }, 'contra quien ataca a otro aliado'], [/mismo enemigo te ataca 2 veces/, { si: 'rival_repite' }, 'contra quien repite ataque'],
  [/efecto de estado beneficioso activo/, { si: 'beneficio' }, 'con una mejora activa'], [/cada enemigo derrotado durante el combate/, { si: 'derrotados', max: 2 }, 'por cada enemigo derrotado, hasta 2'],
]
/** Qué lo provoca. */
const EVENT: [RegExp, Any, string][] = [
  [/defensa es critica/, { cuando: 'defiendo_critico' }, 'Con una defensa crítica'], [/cada 3 defensas exitosas/, { cuando: 'aguanto', cada: 3 }, 'Cada tres defensas sin daño'],
  [/saca 1 natural/, { cuando: 'pifia_rival', cac: 1 }, 'Si el atacante saca un 1'],
  [/defender con exito un ataque cuerpo a cuerpo|fallen un ataque cuerpo a cuerpo/, { cuando: 'aguanto', cac: 1 }, 'Si se defiende del todo de cerca'],
  [/(?:al|tras) defender con exito|defiendes con exito|enemigo falla (?:su|un) ataque contra ti/, { cuando: 'aguanto' }, 'Si se defiende del todo'],
  [/golpe critico, tu|recibes dano critico|al recibir un golpe critico/, { cuando: 'recibo_critico' }, 'Al recibir un crítico'],
  [/ataquen cuerpo a cuerpo con exito/, { cuando: 'recibo', cac: 1 }, 'Si le hacen daño de cerca'], [/enemigo te inflige dano|al recibir dano/, { cuando: 'recibo' }, 'Al recibir daño'],
  [/rival defiende con exito tu ataque/, { cuando: 'fallo' }, 'Aunque el rival se defienda del todo'],
  [/ataque es critic|tirada de ataque es critica|critico en el ataque/, { cuando: 'critico' }, 'Con un crítico'],
  [/derrotar a una bestia/, { cuando: 'derroto', bestia: true }, 'Al derrotar a una criatura'], [/derrotar a un enemigo/, { cuando: 'derroto' }, 'Al derrotar a un enemigo'],
  [/bajar de la mitad/, { cuando: 'vida_baja', n: 50, una: true }, 'Al bajar de la mitad de la vida'], [/al llegar a 0/, { cuando: 'caigo', una: true }, 'Al caer'],
  [/aliado a 2 metros o menos es derrotado/, { cuando: 'cae_aliado', cerca: 2 }, 'Si cae un aliado cercano'],
  [/al sanar a un aliado|aliados a los que sanes|apoyar a un aliado/, { cuando: 'curo' }, 'Al curar a un aliado'], [/recibes una sanacion/, { cuando: 'me_curan' }, 'Cuando lo curan'],
  [/(?:inicio|final) de (?:cada uno de )?tus? turnos?/, { cuando: 'turno' }, 'Cada turno'], [/al comenzar (?:un|el) combate/, { cuando: 'inicio' }, 'Al empezar'],
  [/al recibir un efecto de estado/, { cuando: 'estado' }, 'Al recibir un estado'],
]
/** Efectos con una redacción propia. */
const OWN: [RegExp, (m: RegExpExecArray, stat: string) => Part | Part[] | string][] = [
  [/domar bestias/, () => 'No cambia el combate'],
  [/ignoras -(\d) de su tirada de defensa/, (m, con) => ({ traits: { bonos: [{ en: 'ataque', si: 'rival_mas_vida', dado: m[1], con }] }, says: `El rival se defiende con ${m[1]} menos si tiene más vida máxima` })],
  [/al atacar, un aliado cercano a eleccion suma/, () => ({ traits: { al: [{ cuando: 'impacto', turno: true, cerca: 2, a_grupo: [next('Orfelita', '1')] }] }, says: 'Al golpear, los aliados cercanos suman 1 a su siguiente ataque' })],
  [/al apoyar a un aliado, este suma/, () => ({ traits: { al: [{ cuando: 'curo', turno: true, a_el: [next('Cantarita', '1d5')] }] }, says: 'Al curar a un aliado, este suma 1d5 a su siguiente ataque. Una vez por turno' })],
  [/quedas en 1 y los enemigos a 2 metros o menos reciben/, () => ({ traits: { fenix: true }, says: 'La primera vez que caería, queda con 1 de vida. No se cuenta el 1d5 a los de alrededor' })],
  [/primer golpe que te dejaria en 0|si quedarias en 0 de vida|puedes actuar 1 turno mas antes de caer/, () => ({ traits: { fenix: true }, says: 'La primera vez que caería, queda con 1 de vida' })],
  [/repetir una tirada de ataque fallida|relanzar cualquier tirada/, () => ({ traits: { repite_pifia: 1 }, says: 'Repite una pifia al atacar, una vez' })],
  [/reroll 1 vez por combate/, () => ({ traits: { repite_pifia: 1, repite_defensa: 1 }, says: 'Repite una pifia al atacar y otra al defender' })],
  [/\+(1d\d+) a una tirada de defensa despues/, (m) => ({ traits: { salva: m[1] }, says: `Una vez suma ${m[1]} a una defensa apurada` })],
  [/(?:permite )?esquivar un ataque con una tirada de destreza \+(1d\d+)/, (m) => ({ traits: { esquiva_bono: m[1] }, says: `+${m[1]} al esquivar` })],
  [/ignorar por completo un efecto de estado|eliminar un efecto de estado danino|pausar un efecto de estado/, () => ({ traits: { al: [{ cuando: 'turno', una: true, quita: true }] }, says: 'Una vez por combate se libra de un estado' })],
  [/estado que (?:recibiste|recibas) se (?:envia|devuelve)|primer efecto de estado enemigo que recibas/, () => ({ traits: { espejo: true }, says: 'El primer estado que le ponen vuelve a quien se lo puso' })],
  [/duracion de los efectos de estado beneficiosos/, () => ({ traits: { mejoras: 1 }, says: 'Las mejoras de 2 turnos o más le duran uno más' })],
  [/efectos de veneno que apliques duran \+(\d)/, (m) => ({ traits: { plazos: [{ clase: 'veneno', mas: +m[1], mio: true }] }, says: `Su veneno dura ${m[1]} turno más` })],
  [/movilidad y que apliques duran/, () => ({ traits: { plazos: [{ clase: 'movilidad', mas: 1, mio: true }] }, says: 'Lo que pone para frenar dura 1 turno más' })],
  [/efectos de movilidad que apliques duran/, (_m, con) => ({ traits: { plazos: [{ clase: 'movilidad', mas: 1, mio: true }], bonos: [{ en: 'ataque', si: 'rival_lento', dado: '1d5', con }] }, says: 'Lo que pone para frenar dura 1 turno más, y suma 1d5 contra quien ya está frenado' })],
  [/efectos de quemadura que apliques duran/, () => ({ traits: { plazos: [{ clase: 'quemadura', mas: 1, mio: true, dano: 1 }] }, says: 'Sus quemaduras duran 1 turno más y hacen 1 más' })],
  [/estado daninos que apliques hacen \+(\d) de dano/, (m) => ({ traits: { plazos: [{ clase: 'dano', mas: 0, mio: true, dano: +m[1] }] }, says: `Lo que hace daño por turno hace ${m[1]} más` })],
  [/inmune a los efectos de quemadura/, () => ({ traits: { inmune_a: ['quemadura'], plazos: [{ clase: 'frio', mas: 1 }] }, says: 'No se quema, pero la congelación le dura 1 turno más' })],
  [/efectos de (sangrado|quemadura|veneno) (?:causan|hacen) la mitad/, (m) => ({ traits: { mitades: [m[1]] }, says: `El daño por ${m[1]} le hace la mitad` })],
  [/quiten vida de forma porcentual/, () => ({ traits: { mitades: ['porcentual'] }, says: 'Lo que quita un % de vida le hace la mitad' })],
  [/estado mentales/, () => ({ traits: { inmune_a: ['mental'] }, says: 'No le afectan los estados mentales' })],
  [/danino(?:s)? de 1 turno de duracion\.?$/, () => ({ traits: { inmune_a: ['breve'] }, says: 'No le afectan los estados de 1 turno' })],
  [/empuje y derribo/, () => ({ traits: { inmune_a: ['empuje'] }, says: 'No pueden empujarlo' })],
  [/impidan o reduzcan la movilidad/, () => ({ traits: { inmune_a: ['movilidad'] }, says: 'No le afecta lo que limita su movilidad' })],
  [/aturdimiento y desorientacion duran -1/, () => ({ traits: { plazos: [{ clase: 'aturdir', mas: -1 }] }, says: 'Aturdir y desorientar le duran 1 turno menos, mínimo 1' })],
  [/veneno duran -1 turno contra ti/, () => ({ traits: { plazos: [{ clase: 'veneno', mas: -1 }], bonos: [{ en: 'defensa', si: 'bestia', dado: '1d5' }] }, says: 'El veneno le dura 1 turno menos, y suma 1d5 de defensa contra criaturas' })],
  [/reduzcan tus estadisticas duran -1/, () => ({ traits: { plazos: [{ clase: 'stats', mas: -1 }] }, says: 'Lo que baja sus estadísticas dura 1 turno menos, mínimo 1' })],
  [/estado duran -1 turno contra ti/, () => ({ traits: { plazos: [{ clase: 'todo', mas: -1, min: 3 }] }, says: 'Los estados de 3 turnos o más le duran uno menos' })],
  [/ataque critico recibido se trata como|primer ataque critico que recibas/, () => ({ traits: { frena_critico: 1 }, says: 'El primer crítico que recibe cuenta como golpe normal' })],
  [/criticos recibidos hacen la mitad/, () => ({ traits: { frena_critico: 99 }, says: 'Los críticos no le hacen más daño' })],
  [/primer ataque que recibas en cada combate hace -(\d+)/, (m) => ({ traits: { bonos: [{ en: 'reduce', si: 'siempre', dado: m[1], una: true }] }, says: `El primer ataque que recibe hace ${m[1]} menos` })],
  [/carnifice (?:y de fuego )?hace la mitad/, () => ({ traits: { ante_pct: { 'Carnífice': -50 } }, says: 'El daño Carnífice le hace la mitad' })],
  [/reduce en -1 el dano recibido\. contra bestias, reduce en -2/, () => ({ traits: { bonos: [{ en: 'reduce', si: 'siempre', dado: '1' }, { en: 'reduce', si: 'bestia', dado: '1' }] }, says: 'Recibe 1 menos, 2 contra criaturas' })],
  [/bestias tienen -(\d) a sus tiradas/, (m) => ({ traits: { bonos: [{ en: 'defensa', si: 'bestia', dado: m[1] }] }, says: `Las criaturas le atacan con ${m[1]} menos` })],
  [/(?:enemigos|ataques)[^.]*?(?:a mas de (4) metros|a distancia)[^.]*?tienen -(\d*d?\d+)/, (m) => /aliado a 1 metro detras/.test(m.input) ? 'Protege a quien tiene detrás, y aquí no hay detrás ni delante' : ({ traits: { bonos: [{ en: 'defensa', si: 'lejos', n: m[1] ? 5 : 2, dado: m[2] }] }, says: `Los ataques desde ${m[1] ? 'más de 4 metros' : 'lejos'} pierden ${m[2]}` })],
  [/no pueden ser menores a (\d+)/, (m) => ({ traits: { bonos: [{ en: 'suelo_defensa', si: 'bestia', dado: m[1] }] }, says: `Contra criaturas su defensa no baja de ${m[1]}` })],
  [/minimo de (\d+) en el dado/, (m, con) => ({ traits: { bonos: [{ en: 'suelo', si: 'primera', una: true, dado: m[1], con }] }, says: `Su primer ataque a distancia saca ${m[1]} como mínimo` })],
  [/alejar" reduce en -1/, () => ({ traits: { recargas: { alejar: -1 } }, says: 'Alejar tarda 1 turno menos' })],
  [/prioridad a las bestias/, () => ({ traits: { prioridad_bestias: 1 }, says: 'Las criaturas lo atacan antes' })],
  [/enemigos tienen prioridad en atacarte/, () => ({ traits: { llama: 50 }, says: 'Los enemigos lo atacan antes mientras tenga más de la mitad de la vida' })],
  [/prioridad en ti la pierde/, () => ({ traits: { prioridad: -1 }, says: 'Atrae menos los golpes' })],
  [/redirigir el ataque recibido por el usuario hacia un aliado/, () => ({ skill: blank('Mystralita', { hueco: 'defensiva', una: true, defensa: 'desvia', solo: true }), says: 'Una vez desvía a un aliado un golpe fuerte contra él. Se cuenta la mitad del daño, como en Thaen' })],
  [/recibir en lugar de un aliado|redirigir hacia ti un ataque/, () => ({ skill: blank('Interponerse', { hueco: 'defensiva', una: true, defensa: 'cubre' }), says: 'Recibe el golpe de un aliado' })],
  [/refleja una magia/, () => 'Es de magia'],
  [/ataques a distancia contra ti y los aliados/, () => ({ skill: blank('Barrera', { hueco: 'defensiva', una: true, defensa: 'anula' }), says: 'Una vez anula un ataque a distancia contra el bando' })],
  [/empuja al objetivo (\d) metros/, (m) => ({ traits: { al: [{ cuando: 'critico', empuja: +m[1] }] }, says: `Con un crítico empuja ${m[1]} metros` })],
  [/embestir con el escudo/, () => ({ skill: blank('Embestida con el escudo', { una: true, golpes: 1, stat: 'Fuerza', extra: '1d5', alcance: [0, 1] }), says: 'Una vez embiste: Fuerza + 1d5' })],
  [/realizas un contraataque inmediato/, () => ({ traits: { al: [{ cuando: 'defiendo_critico', dano: '1dFuerza' }] }, says: 'Con una defensa crítica devuelve un golpe con su dado de Fuerza' })],
  [/coloca una trampa/, () => ({ skill: blank('Trampa', { hueco: 'menor', una: true, enemigos: [e('Trampa', 1, { dano: '1d10' })] }), says: 'Una vez, un enemigo recibe 1d10' })],
  [/siguiente ataque que recibas tiene -1d5/, () => ({ traits: { bonos: [{ en: 'defensa', si: 'siempre', dado: '1d5', una: true }] }, says: 'Un ataque contra él pierde 1d5' })],
  [/sacrificar 3 puntos de vida/, () => ({ skill: blank('Rubí del Pacto', { hueco: 'menor', cd: 1, propio: [next('Pacto', '1d10')], coste_pct: 2 }), says: 'Paga vida para sumar 1d10 a un ataque' })],
  [/marca a un enemigo: tus ataques contra el suman \+(\d+)/, (m) => ({ skill: blank('Marca del Estratega', { hueco: 'menor', inicio: true, una: true, marca: true, propio: [e('Marca del Estratega', 99, { ataque: m[1] })] }), says: `Marca a un enemigo al empezar: +${m[1]} contra él` })],
  [/un aliado a eleccion suma \+(1d\d+) a su primera tirada/, (m) => ({ skill: blank('Mil Coros', { hueco: 'menor', inicio: true, una: true, uno: true, otro: true, grupo: [e('Mil Coros', 99, { usos: 1, ataque: m[1] })] }), says: `Al empezar, un aliado suma ${m[1]} a su primer ataque` })],
  [/aliados a 3 metros o menos suman \+1 a su primera tirada/, () => ({ traits: { al: [{ cuando: 'inicio', a_grupo: [e('Clarín', 99, { usos: 1, ataque: '1' })] }] }, says: 'Al empezar, los aliados suman 1 a su primer ataque' })],
  [/un aliado a 2 metros o menos suma \+1d5 a su tirada de defensa/, () => ({ skill: blank('Vanguardita', { hueco: 'menor', una: true, uno: true, otro: true, grupo: [guard('Vanguardita', '1d5')] }), says: 'Una vez, un aliado suma 1d5 a una defensa' })],
  [/enemigo objetivo ataca a otro enemigo/, () => ({ skill: blank('Plata Charlatana', { hueco: 'menor', una: true, enemigos: [e('Confundido', 1, { sin_atacar: true, sin_regular: true })] }), says: 'Una vez, un enemigo pierde su ataque. No se cuenta el daño que haga a otro' })],
  [/aliados a (\d) metros? (?:o menos )?(?:de ti )?(?:suman|reciben) [+-]1 (?:a sus tiradas de defensa|de dano)|dano que recibe un aliado a 2 metros|a partes iguales|dano dirigido a un aliado|ambos suman \+1 a las tiradas de defensa|todos suman \+1 a sus tiradas de defensa/, () => ({ traits: { al: [{ cuando: 'turno', cerca: 2, a_grupo: [e('Al abrigo del escudo', 1, { defensa: '1' })] }], ...(/ambos/.test(_text) ? { bonos: [{ en: 'defensa', si: 'aliados', n: 2, min: 1, dado: '1' }] } : {}) }, says: 'Los aliados cercanos suman 1 a su defensa' })],
  [/un aliado a 2 metros o menos que quedaria en 0/, () => ({ skill: blank('Trono Hueco', { hueco: 'defensiva', una: true, defensa: 'cubre' }), says: 'Una vez salva a un aliado de un golpe mortal. Se cuenta como recibir él ese golpe' })],
  [/aliados a 2 metros o menos ignoran el siguiente efecto/, () => ({ skill: blank('Selenita', { hueco: 'menor', una: true, limpia: true, cerca: 2 }), says: 'Una vez limpia los estados de los aliados cercanos' })],
  [/tus curaciones eliminan un efecto/, () => 'Los estados de 1 turno acaban antes de que la cura llegue'],
  [/curaciones que realices otorgan \+(\d)/, (m) => ({ traits: { cura_extra: m[1] }, says: `Sus curas suman ${m[1]}` })],
  [/primera curacion (?:que realices en cada|del) combate suma \+(\d*d?\d+)/, (m) => ({ traits: { cura_primera: m[1] }, says: `Su primera cura suma ${m[1]}` })],
  [/cuando recibes una sanacion, obtienes \+(\d*d?\d+)/, (m) => ({ traits: { al: [{ cuando: 'me_curan', turno: true, cura: m[1] }] }, says: `Cuando lo curan recupera ${m[1]} más, una vez por turno` })],
  [/aliado a 2 metros o menos recibe sanacion/, () => ({ traits: { al: [{ cuando: 'curan_aliado', turno: true, cura: '1' }] }, says: 'Cuando curan a un aliado cercano recupera 1, una vez por turno' })],
  [/tirada de defensa es 20 o mas[^.]*entrar en sigilo/, () => ({ traits: { al: [{ cuando: 'defiendo_critico', esconde: 1 }] }, says: 'Con una defensa muy alta entra en sigilo sin gastar acción' })],
  [/enemigo que no te habia detectado y tu tirada es (\d+)/, (m) => ({ traits: { sigue_oculto: +m[1] }, says: `Si golpea desde el sigilo y saca ${m[1]} o más, sigue escondido` })],
  [/debe atacarte tambien en su siguiente turno/, () => ({ traits: { al: [{ cuando: 'aguanto', a_el: [e('Provocado', 1, { obliga: 'yo' })] }] }, says: 'Quien falla contra él tiene que atacarle también en su siguiente turno' })],
  [/desorientado: -1 a su siguiente/, () => ({ traits: { al: [{ cuando: 'aguanto', a_el: [e('Deslumbrado', 2, { usos: 1, menos_ataque: '1' })] }] }, says: 'Si se defiende del todo, el rival ataca con 1 menos' })],
  [/atacante tiene -1 a su siguiente/, () => ({ traits: { al: [{ cuando: 'aguanto', a_el: [e('Contrafuerte', 2, { usos: 1, menos_ataque: '1', contra: 'yo' })] }] }, says: 'Si se defiende del todo, ese rival ataca con 1 menos' })],
  [/no puede perseguirte/, () => ({ traits: { al: [{ cuando: 'alejo', a_el: [e('Sin rastro', 1, { traba: true })] }] }, says: 'Al alejarse, el enemigo más cercano no puede seguirlo en su siguiente turno' })],
  [/pierden 1 metro de movimiento|queda enredado/, (m) => ({ traits: { al: [/derrotar/.test(m.input) ? { cuando: 'derroto', a_todos: 2, a_el: [e('Frenado', 1, { lento: 1 })] } : { cuando: 'aguanto', ...(/cuerpo a cuerpo/.test(m.input) && { cac: 1 }), a_el: [e('Frenado', 1, { lento: 1 })] }] }, says: /derrotar/.test(m.input) ? 'Al derrotar a alguien, los enemigos cercanos pierden 1 metro de paso' : 'Quien falla contra él pierde 1 metro de paso durante 1 turno' })],
  [/ataque suma \+1d10 y las marcas se reinician/, (_m, con) => ({ traits: { al: [{ cuando: 'derroto', cada: 3, a_mi: [e('Tres marcas', 99, { usos: 1, ataque: '1d10', con })] }] }, says: 'Cada tres derrotados, su siguiente ataque suma 1d10' })],
  [/embestida con el escudo suma/, () => 'Solo mejora la embestida que da Cúspidita'],
  [/defensa como critica/, () => ({ traits: { salva: '1dConstitución' }, says: 'Una vez convierte una defensa apurada en crítica. Se cuenta como otro dado de Constitución' })],
  [/constitucion en lugar de fuerza|sumar otra estadistica a eleccion/, () => ({ traits: { bonos: [{ en: 'defensa', si: 'siempre', dado: '1', una: true }] }, says: 'Solo cambia la defensa absoluta: casi no se nota' })],
  [/alcance del arma/, () => ({ traits: { alcance: 1 }, says: '1 metro más de alcance' })],
  [/no te moviste en tu turno, suma \+2 a las tiradas de defensa\. si te moviste, restas -1/, () => ({ traits: { bonos: [{ en: 'defensa', si: 'quieto', dado: '2' }, { en: 'defensa', si: 'movido', n: 1, dado: '-1' }] }, says: '+2 de defensa si no se movió; −1 si se movió' })],
  [/aumenta en \+(\d) metros? tu movimiento(?: durante el primer turno)?/, (m) => ({ traits: /primer turno/.test(m[0]) ? { arranque: +m[1] } : { paso: +m[1], ...(/-1 a constitucion/.test(m.input) && { bonos: [{ en: 'defensa', si: 'siempre', dado: '-1' }] }) }, says: `Camina ${m[1]} metro${m[1] === '1' ? '' : 's'} más${/primer turno/.test(m[0]) ? ' en su primer turno' : ''}` })],
  [/puedes moverte (?:hasta )?(\d) metros? sin gastar/, (m) => ({ traits: { al: [{ cuando: /critico/.test(m.input) ? 'critico' : /derrotar/.test(m.input) ? 'derroto' : 'aguanto', anda: +m[1] }] }, says: `${/critico/.test(m.input) ? 'Con un crítico' : /derrotar/.test(m.input) ? 'Al derrotar a un enemigo' : 'Si se defiende del todo'}, anda ${m[1]} metro${m[1] === '1' ? '' : 's'} más la próxima vez que se mueva` })],
  [/reduce en -1 metro tu movimiento, pero suma \+1/, () => ({ traits: { paso: -1, bonos: [{ en: 'defensa', si: 'siempre', dado: '1' }] }, says: '+1 de defensa, pero camina 1 metro menos' })],
  [/no pueden moverte ni empujarte/, () => ({ traits: { inmune_a: ['empuje'], paso: -1, bonos: [{ en: 'defensa', si: 'siempre', dado: '1' }] }, says: '+1 de defensa y no pueden empujarlo, pero camina 1 metro menos' })],
  [/vida maxima en \+(\d+) puntos/, (m) => ({ traits: { al: [{ cuando: 'inicio', vida: +m[1] }], ...(/-1 metro/.test(m.input) && { paso: -1 }), ...(/vida completa/.test(m.input) && { bonos: [{ en: 'defensa', si: 'vida_llena', dado: '1' }] }) }, ...(/de dia/.test(m.input) && { when: 'dia' as const }), says: `+${m[1]} de vida${/vida completa/.test(m.input) ? ' y +1 de defensa con la vida completa' : ''}${/-1 metro/.test(m.input) ? ', pero camina 1 metro menos' : ''}${/de dia/.test(m.input) ? ', de día' : ''}` })],
  [/puntos? de vida temporal/, (m) => { const n = +(/\+(\d+) puntos? de vida temporal/.exec(m.input)?.[1] ?? 1), tope = +(/maximo \+?(\d+)/.exec(m.input)?.[1] ?? 0), cuando = /al comenzar/.test(m.input) ? 'inicio' : /inicio de cada/.test(m.input) ? 'turno' : 'aguanto'; return { traits: { al: [{ cuando, vida: n, tope: tope || n }] }, says: `${{ inicio: 'Al empezar', turno: 'Cada turno', aguanto: 'Si se defiende del todo' }[cuando]} gana ${n} de vida temporal${tope ? `, hasta ${tope}` : ''}` } }],
  [/ataques? de bestias contra ti hacen -(\d)/, (m) => ({ traits: { bonos: [{ en: 'reduce', si: 'bestia', dado: m[1] }] }, says: `Recibe ${m[1]} menos de las criaturas` })],
  [/de dia suma \+1 a las tiradas de defensa\. de noche/, (_m, con) => [{ traits: { bonos: [{ en: 'defensa', si: 'siempre', dado: '1' }] }, when: 'dia', says: 'De día, +1 de defensa' }, { traits: { bonos: [{ en: 'ataque', si: 'siempre', dado: '1', con }] }, when: 'noche', says: 'De noche, +1 de ataque' }]],
  [/rebota: segundo ataque/, () => ({ traits: { al: [{ cuando: 'fallo', cac: 2, dano: '1d5' }] }, says: 'Si falla de lejos, el proyectil rebota. Se cuenta como 1d5 de daño' })],
  [/revela la vida actual|cambiar el objetivo de tu ataque|intercambiar los resultados/, () => 'Lo decide quien juega'],
  [/otra estadistica el dado de destreza/, () => ({ traits: {}, says: 'Cura con otra estadística en vez de Destreza. Aquí cada cura ya usa la que dice su texto' })],
  [/cuando huyas de un combate/, () => ({ traits: { escapa: 1 }, says: 'Al huir cuenta como si estuviera 1 metro más lejos' })],
  [/bioma natural/, () => ({ traits: { al: [{ cuando: 'turno', cura: '1' }] }, idle: true, says: 'En un bioma natural recupera 1 de vida cada turno. Márcalo si es el caso' })],
]
let _text = ''
const plus = (d: string) => (d.startsWith('-') ? `−${d.slice(1)}` : `+${d}`)
/** Lee un efecto de mineral con condición. Texto: por qué no se simula. */
export function mineral(text: string, kind: string, stat: string, name: string): Part | Part[] | string {
  const f = fold(text).replace(/\s+/g, ' ').trim(); _text = f
  const con = kind === 'arma' ? stat : ''
  if (/\bmagias?\b|chispa|carga a menor|categoria menor/.test(f)) return 'Es de magia'
  for (const [r, make] of OWN) { const m = r.exec(f); if (m) return make(m, con) }
  const when = /de noche|durante la noche|zona oscura/.test(f) ? 'noche' as const : /de dia/.test(f) ? 'dia' as const : undefined
  const dice = /(?:suma[nr]?|sumas|obtienes|adicional de|otorga|ignoras|reduce en) (?:un )?([+-]?\d*d?\d+)/.exec(f)?.[1]?.replace(/^\+/, '')
  // Lo que pasa cuando ocurre algo.
  for (const [r, ev, start] of EVENT) {
    if (!r.test(f)) continue
    const al: Any = { ...ev, ...(/1 vez por turno|no se acumula/.test(f) && { turno: true }), ...(/1 vez por combate/.test(f) && { una: true }) }
    const heal = /recupera[ns]? (\d*d?\d+)/.exec(f)?.[1], hurt = /reciben? (\d*d?\d+) (?:puntos? )?de dano/.exec(f)?.[1], more = /siguiente (?:tirada de |ataque)?([a-z]*)[^.]*? suman? \+(\d*d?\d+)|suman? \+(\d*d?\d+) a su siguiente tirada(?: de (\w+))?/.exec(f)
    let says = ''
    if (heal && /aliados/.test(f)) { al.cura_grupo = heal; al.cerca = 2; says = `los aliados cercanos recuperan ${heal}` } else if (heal) { al.cura = heal; says = `recupera ${heal} de vida` }
    else if (hurt) { al.dano = hurt; says = `el rival recibe ${hurt} de daño` }
    else if (/envenenado|quemadura/.test(f)) { const x = /quemadura/.test(f) ? BURN : POISON; al.a_el = [x]; says = `el rival pierde 1 de vida durante 2 turnos` }
    else if (/empujar/.test(f)) { al.empuja = 1; says = 'lo empuja 1 metro' }
    else if (more) {
      const d = more[2] ?? more[3], w = `${more[1] ?? ''} ${more[4] ?? ''}`, team = /aliados?[^.]* (?:suman?|suma)|este suma/.test(f)
      const x = [...(!/defensa/.test(w) ? [next(name, d)] : []), ...(/defensa/.test(w) ? [guard(name, d)] : [])]
      if (team && ev.cuando === 'curo') al.a_el = x; else if (team) { al.a_grupo = x; al.cerca = 2 } else al.a_mi = x
      if (ev.cuando === 'aguanto' && /maximo \+3/.test(f)) al.a_mi = [e(name, 2, { usos: 1, ataque: '1' })]
      says = `${team ? 'el aliado suma' : 'suma'} ${d} a su siguiente ${/defensa/.test(w) ? 'defensa' : 'ataque'}`
    } else if (dice && ev.cuando === 'critico') { return { traits: { al: [{ ...al, dano: dice }] }, says: `Con un crítico, ${dice} más de daño` } }
    else continue
    const low = ev.cuando === 'turno' && /menos de la mitad/.test(f)
    if (low) return { traits: { mientras: [{ n: 50, estado: e(name, 9999, { cura: heal ?? '1' }) }] }, says: `Con menos de la mitad de la vida recupera ${heal} cada turno` }
    return { traits: { al: [al] }, ...(when && { when }), says: `${start}, ${says}${al.una ? '. Una vez por combate' : ''}` }
  }
  if (/aplica quemadura/.test(f)) return { traits: { al: [{ cuando: 'impacto', una: true, cac: 1, a_el: [BURN] }] }, says: 'Una vez, su golpe cercano quema: 1 de vida durante 2 turnos' }
  if (/reduce en -(\d) la tirada de defensa del rival/.test(f)) return { traits: { bonos: [{ en: 'ataque', si: 'siempre', dado: '2', con }] }, says: 'El rival se defiende con 2 menos' }
  // Un bono con condición.
  const c = WHEN.find(([r]) => r.test(f))
  if (dice && (c || when)) {
    const max = /maximo (?:de )?\+(\d+)/.exec(f)?.[1], cut = /reduce en -\d+ el dano/.test(f), d = dice.replace(/^-/, '')
    const base = { ...(c?.[1] ?? { si: 'siempre' }), dado: d, ...(max && !(c?.[1] as Any)?.max && { max: +max }) } as Any
    const guardian = /defensa(?! del rival)|constitucion|a (?:todas )?tus tiradas(?! de)/.test(f), attack = /ataque(?!s? a distancia)|lanzamiento|tiradas? del usuario|a (?:todas )?tus tiradas(?! de)|a la tirada|adicional/.test(f) && !/^la primera defensa/.test(f) && !(/^\+1 a constitucion/.test(f)) && !/tiradas? de defensa contra ataques?/.test(f)
    const both = /ultimo aliado en pie/.test(f)
    const bonos = cut ? [{ ...base, en: 'reduce' }] : both ? [{ ...base, en: 'defensa', dado: '2' }, { ...base, en: 'ataque', dado: '1d5' }]
      : [...(attack || !guardian ? [{ ...base, en: 'ataque', con: c?.[1].si === 'lejos' && kind === 'arma' ? stat : con }] : []), ...(guardian ? [{ ...base, en: 'defensa' }] : [])]
    const what = cut ? `recibe ${d} menos` : both ? '+2 de defensa y +1d5 de ataque' : `${plus(d)} de ${[...(attack || !guardian ? ['ataque'] : []), ...(guardian ? ['defensa'] : [])].join(' y ')}`
    const says = `${what}${c ? ` ${c[2]}` : ''}${when ? `, ${when === 'noche' ? 'de noche' : 'de día'}` : ''}`
    return { traits: { bonos }, ...(when && { when }), says: says[0].toUpperCase() + says.slice(1) }
  }
  return 'No cambia el combate'
}

/* ---------- Genética ---------- */
const GENE: [RegExp, Part][] = [
  [/vulnerabilidad estructural/, { traits: { ante_pct: { Perforante: 25, Contundente: 25, Cortante: 25 } }, says: 'Perforante, Contundente y Cortante le hacen un 25 % más' }],
  [/corazon inestable/, { traits: { mientras: [{ n: 25, estado: e('Corazón Inestable', 9999, { stat_pct: 25, stat: 'mejor' }) }] }, says: 'Con menos del 25 % de vida, su mejor estadística de ataque baja un 25 %' }],
  [/sangre absorbente/, { traits: { plazos: [{ clase: 'dano', mas: 1 }] }, says: 'Lo que le quita vida por turno dura 1 turno más' }],
  [/sangre coagulante/, { traits: { plazos: [{ clase: 'dano', mas: -2 }] }, says: 'Lo que le quita vida por turno dura 2 turnos menos, mínimo 1' }],
  [/rechazo solar/, { traits: { ante_pct: { Radiante: 50 }, plazos: [{ clase: 'ceguera', mas: 2 }] }, says: 'Radiante le hace un 50 % más y la ceguera le dura 2 turnos más' }],
  [/regeneracion superior/, { traits: { al: [{ cuando: 'turno', cura: '5' }] }, says: 'Recupera 5 de vida cada turno' }],
  [/musculatura degenerativa/, { traits: { degenera: true }, says: 'Corrupto y Debilitante le quitan el 50 % en vez del 25 %' }],
  [/atraccion de entidades/, { traits: { prioridad_bestias: 1 }, says: 'Las criaturas lo atacan antes' }],
  [/alas vestigiales/, { traits: { aleja: 2 }, says: 'Al alejarse, el doble de metros' }],
  [/sangre ignea/, { traits: { al: [{ cuando: 'recibo_critico', cerca: 2, dano: '1dConstitución/2' }] }, says: 'Al recibir un crítico, el atacante recibe la mitad de su dado de Constitución si está a 2 metros' }],
  [/sangre glacial/, { traits: { al: [{ cuando: 'recibo_critico', cerca: 2, a_el: [e('Inmovilizado', 1, { sin_menor: true })] }] }, says: 'Al recibir un crítico, inmoviliza al atacante si está a 2 metros' }],
  [/sangre electrica/, { traits: { al: [{ cuando: 'recibo_critico', cerca: 2, a_el: [e('Paralizado', 1, { sin_atacar: true })] }] }, says: 'Al recibir un crítico, paraliza al atacante si está a 2 metros' }],
  [/dulce aroma/, { traits: { aroma: true }, says: 'Quien lo ataca de cerca tira 1d4: con un 4, el golpe va a otro aliado' }],
  [/destino maldito/, { traits: { desafio: -2 }, says: '−2 en los desafíos del combate: esconderse, escaramuzas, proteger y escapar' }],
  [/fortuna brillante/, { traits: { desafio: 2 }, says: '+2 en los desafíos del combate: esconderse, escaramuzas, proteger y escapar' }],
]
const GENE_OFF: [RegExp, string][] = [[/garras retractiles/, 'Sus golpes sin armas hacen daño Cortante'], [/conexion caotica/, 'Cada réquiem disonante le cuesta un 5 % de su vida'], [/inestabilidad morfologica/, 'Ya está contado en la vida de su hoja'], [/brazo faltante|cuatro brazos/, 'Solo cambia lo que puede llevar puesto']]
export function gene(name: string, text: string, b: Body): Part | string | undefined {
  const f = fold(name)
  if (/cuerno oseo/.test(f)) return { skill: blank(name, { cd: 7, golpes: 1, extra: `${b.count.Constitución ?? 1}d${b.stats.Constitución ?? 1}`, alcance: [0, 1] }), says: 'Un golpe cercano que suma su dado de Constitución. Recarga de 7 turnos' }
  const x = GENE.find(([r]) => r.test(f))?.[1]
  if (x) return JSON.parse(JSON.stringify(x).replace('1dConstitución/2', `1d${Math.max(1, Math.floor((b.stats.Constitución ?? 2) / 2))}`)) as Part
  const o = GENE_OFF.find(([r]) => r.test(f))?.[1]
  if (o) return { traits: {}, says: o }
  return /desaf[ií]o|aprender una magia|asesinar a tu rival/i.test(text) ? 'No cambia el combate' : undefined
}

/* ---------- Escaramuzas ---------- */
const TRICKS: Record<string, string> = {
  'sin escape': 'Si un rival a 1 metro se aleja o intenta escapar, le ataca en el acto', 'factor sorpresa': 'Desde el sigilo, el primer golpe a quien va por detrás en la iniciativa no lo descubre',
  'dedo en la llaga': 'Al acabar su turno, con 10 o más en Inteligencia alarga 1 turno el sangrado de un rival', 'expropiacion': 'Si un rival a 1 metro usa un consumible, con 15 o más en Inteligencia se lo quita',
  'rapina letal': 'Escondido, si un rival a 1 metro ataca a un aliado que tiene al lado, le ataca en el acto', 'entre el polvo': 'Si se defiende del todo de un ataque en área, con 10 o más en Inteligencia se esconde 2 turnos',
  'abrelatas': 'Contra un rival aturdido y pegado a él, con 15 o más en Inteligencia golpea como desde el sigilo', 'rata escurridiza': 'Con 15 o más en Inteligencia se suelta de un aturdimiento físico. Un intento por aturdimiento',
  'a plena vista': 'Si le atacan justo al salir del sigilo, con 15 o más se defiende con Inteligencia; si falla, recibe el golpe sin defensa',
}
export const trick = (name: string): Part | undefined => { const k = fold(name).trim(), says = TRICKS[k]; return says ? { traits: { escaramuzas: [k] }, says: `${says}. Una escaramuza por ronda como mucho` } : undefined }

/* ---------- Razas ---------- */
type Race = { name: string } & Part & { slot?: string }
const R = (name: string, says: string, traits: Row, more: Partial<Race> = {}): Race => ({ name, says, traits, ...more })
const S = (name: string, says: string, skill: Row, more: Partial<Race> = {}): Race => ({ name, says, skill: blank(name, skill), ...more })
export function race(of: string, armor = false): Race[] {
  const f = fold(of)
  if (/human/.test(f)) return [R('Instinto de supervivencia', 'Con menos del 25 % de vida, +5 de Fuerza. Alejar tarda 1 turno menos', { bonos: [{ en: 'ataque', si: 'vida_bajo', n: 25, dado: '5', con: 'Fuerza' }], recargas: { alejar: -1 } })]
  if (/elfos? lunar/.test(f)) return [R('Hijos de la Luna', 'De noche tiene ventaja al buscar a quien se esconde', { sigilo: { ve_ventaja: 1 } }, { when: 'noche' })]
  if (/\belfos?\b/.test(f)) return [R('Cuerpo Ágil', '+1d2 al esquivar, al esconderse y al buscar. Alejar tarda 1 turno menos', { esquiva_bono: '1d2', sigilo: { bono: '1d2', ve_bono: '1d2' }, recargas: { alejar: -1 } })]
  if (/enan/.test(f)) return [R('Defensa del enano', `Usa la defensa absoluta y ataca en el mismo turno. Alejar tarda 1 turno más${armor ? '. Con armadura completa, +5 de defensa' : ''}`, { absoluta_ataca: true, recargas: { alejar: 1 }, ...(armor && { bonos: [{ en: 'defensa', si: 'siempre', dado: '5' }] }) })]
  if (/orco/.test(f)) return [S('Rugido', 'Marca a un enemigo 3 turnos: +5 de ataque contra él y −2 de defensa contra los demás', { hueco: 'menor', cd: 6, marca: true, propio: [e('Rugido', 3, { ataque: '5' })] }), R('Furia orca', 'Con menos de la mitad de la vida, el ataque de sacrificio no tiene recarga', { bajo_sacrificio: true })]
  if (/goblin/.test(f)) return [S('Escurridizo', 'Con menos de la mitad de la vida evita un ataque directo', { hueco: 'defensiva', cd: 5, defensa: 'evita', cuando: 'propio' }), R('Sangre goblin', 'El ataque de sacrificio y escapar tardan 1 turno menos. No lo intimidan', { recargas: { sacrificio: -1, escapar: -1 }, inmune_a: ['mental'] })]
  if (/tinzard/.test(f)) return [R('Escamas del Tinzard', 'Cada 3 turnos recupera 5 de vida. +1 de ataque y defensa por cada 10 % de vida perdida, hasta 5', { cada: 3, regenera: 5, bonos: [{ en: 'ataque', si: 'vida_falta_pct', n: 10, max: 5, dado: '1' }, { en: 'defensa', si: 'vida_falta_pct', n: 10, max: 5, dado: '1' }] })]
  if (/cronolit/.test(f)) return [R('Cuerpo de roca', 'Cada 3 turnos recupera 5 de vida. Cortante le hace 5 menos; Contundente, 5 más', { cada: 3, regenera: 5, ante: { Cortante: -5, Contundente: 5 } })]
  if (/asmana/.test(f)) return [R('Diseño Celeste', 'No sangra ni queda ciego. +2 al buscar a quien se esconde', { inmune_a: ['sangrado', 'ceguera'], sigilo: { ve_raza: 2 } })]
  if (/arachn/.test(f)) return [R('Ocho patas', 'Alejar tarda 1 turno menos', { recargas: { alejar: -1 } }), S('Araña: red', 'Un enemigo pierde su acción regular y su menor 1 turno', { cd: 6, enemigos: [e('Enredado', 1, { sin_regular: true, sin_menor: true })] }), S('Araña: mordisco', 'La araña muerde: 1d5 Tóxico', { cd: 6, enemigos: [e('Envenenado', 3, { vida_pct: 5 }), e('Mordisco', 1, { dano: '1d5' })] }, { idle: true }), R('Araña: visión nocturna', 'Al buscar a quien se esconde suma su Arcano a su Inteligencia', { sigilo: { ve_stat: 'Arcano' } }, { idle: true })]
  if (/feeric/.test(f)) return [S('Cuento de Hada', 'Una vez, un aliado gana 1d12 de ataque y defensa hasta bajar del 25 % de vida', { una: true, uno: true, otro: true, grupo: [e('Cuento de Hada', 99, { ataque: '1d12', defensa: '1d12', rompe: 25 })] }),
    R('Casta Ninfeé', 'Esconderse y escapar tardan 1 turno menos. Marca solo su casta', { sigilo: { espera: -1 }, recargas: { escapar: -1 } }, { idle: true }), S('Casta Seileé', 'Los enemigos atacan antes a un aliado durante 4 turnos', { hueco: 'menor', cd: 7, uno: true, otro: true, grupo: [e('Reclamo', 4, { prioridad: 2, defensa: '1' })] }, { idle: true }), R('Casta Tumuleé', 'En territorio aliado, 1d10 más de ataque y defensa', { bonos: [{ en: 'ataque', si: 'siempre', dado: '1d10' }, { en: 'defensa', si: 'siempre', dado: '1d10' }] }, { idle: true, when: 'base' }), S('Casta Aufeé', 'Una vez niega un ataque', { hueco: 'defensiva', una: true, defensa: 'evita' }, { idle: true })]
  if (/fioner/.test(f)) return [R('Ligereza', 'Alejar, acercar y escapar tardan 1 turno menos. El ataque de sacrificio le hace la mitad', { recargas: { alejar: -1, acercar: -1, escapar: -1 }, medio_sacrificio: true })]
  if (/girsec/.test(f)) return [R('Depredador', '+3 contra quien lleva algún estado y +3 contra quien tiene menos de la mitad de la vida', { bonos: [{ en: 'ataque', si: 'rival_estado', dado: '3' }, { en: 'ataque', si: 'rival_bajo', n: 50, dado: '3' }] })]
  if (/kionom/.test(f)) return [R('Utileros y furtivos', 'Espera 1 turno menos para esconderse; alejar y acercar tardan 1 más. +2 de ataque por cada aliado de otra clase, hasta +6', { sigilo: { espera: -1 }, recargas: { alejar: 1, acercar: 1 }, bonos: [{ en: 'ataque', si: 'clases', max: 3, dado: '2' }] })]
  if (/talahri/.test(f)) return [R('Alas', 'Al alejarse, el doble de metros', { aleja: 2 })]
  return []
}

/* ---------- Mochila: flechas, comida y bebida ---------- */
const STAT = (s: string) => ['Fuerza', 'Constitución', 'Inteligencia', 'Arcano', 'Carisma', 'Destreza'].find((x) => fold(x) === fold(s))
/** Lo que se come o se bebe antes de pelear: se suma a la hoja durante el combate. */
export type Meal = { bonus: Record<string, number>; dice: Record<string, string>; life: number; traits: Row; says: string }
export function meal(text: string): Meal | undefined {
  const f = fold(text), out: Meal = { bonus: {}, dice: {}, life: 0, traits: {}, says: text }, bonos: Row[] = []
  let ok = false
  const give = (s: string, n: number) => { out.bonus[s] = (out.bonus[s] ?? 0) + n; ok = true }
  for (const m of f.matchAll(/([+-]\d+)%? (todas las estadisticas|vida maxima|regeneracion|fuerza|constitucion|inteligencia|arcano|carisma|destreza)((?: y (?:fuerza|constitucion|inteligencia|arcano|carisma|destreza))*)/g)) {
    const n = +m[1]
    if (/todas/.test(m[2])) for (const s of ['Fuerza', 'Constitución', 'Inteligencia', 'Arcano', 'Carisma', 'Destreza']) give(s, n)
    else if (/vida/.test(m[2])) { out.life += n; ok = true } else if (/regeneracion/.test(m[2])) { out.traits.al = [{ cuando: 'turno', cura: String(n) }]; ok = true }
    else for (const s of [m[2], ...m[3].split(' y ')].map((x) => STAT(x.trim())).filter(Boolean)) give(s!, n)
  }
  for (const m of f.matchAll(/\+(\d*d\d+) (fuerza|constitucion|inteligencia|arcano|carisma|destreza)/g)) { const s = STAT(m[2]); if (s) { out.dice[s] = [out.dice[s], m[1]].filter(Boolean).join('+'); ok = true } }
  const less = /-(\d+)(%?) dano (?:total |fisico )?recibido/.exec(f), more = /\+(\d+)(%?) dano (?:fisico )?emitido/.exec(f)
  if (less) { ok = true; if (less[2]) out.traits.ante_pct = Object.fromEntries(['Normal', 'Cortante', 'Contundente', 'Perforante', 'Carnífice', 'Sangrado'].map((k) => [k, -less[1]])); else bonos.push({ en: 'reduce', si: 'siempre', dado: less[1] }) }
  if (more && !more[2]) { ok = true; for (const con of ['Fuerza', 'Destreza', 'Inteligencia']) bonos.push({ en: 'ataque', si: 'siempre', dado: more[1], con }) }
  const heal = /\+(\d+) sanacion/.exec(f); if (heal) { ok = true; out.traits.cura_extra = heal[1] }
  if (bonos.length) out.traits.bonos = bonos
  return ok ? out : undefined
}
/** Flechas con efecto propio: cada una es un ataque a distancia que se gasta. */
export function arrow(name: string, qty: number): Part | undefined {
  const f = fold(name), n = Math.min(5, qty), one = (says: string, x: Row): Part => ({ skill: blank(name, { golpes: 1, stat: 'Destreza', usos: n, ...x }), says: `${says}. Lleva ${n}` })
  if (!/flecha/.test(f)) return undefined
  if (/perforante/.test(f)) return one('Dispara con 1d5 más y daño Perforante', { extra: '1d5', tipos: ['Perforante'] })
  if (/ignea/.test(f)) return one('Dispara con 1d5 más y daño Carnífice', { extra: '1d5', tipos: ['Carnífice'] })
  if (/atadora/.test(f)) return one('Si impacta, el rival pierde su acción regular soltándose. Lo evita con 10 en Fuerza o Destreza', { al_impactar: [e('Atado', 1, { sin_regular: true, sin_alejar: true, resiste: 'Fuerza/Destreza' })] })
  if (/aturdidora/.test(f)) return one('Si impacta, el rival pierde su acción menor. Lo evita con 10 en Constitución', { al_impactar: [e('Aturdido', 1, { sin_menor: true, resiste: 'Constitución' })] })
  if (/marcadora/.test(f)) return one('Su siguiente disparo suma 1d5', { propio: [e('Tinta', 3, { usos: 1, ataque: '1d5', con: 'Destreza' })] })
  if (/explosiva/.test(f)) return one('Alcanza a todos los que estén juntos', { objetivos: 99 })
  return undefined
}
