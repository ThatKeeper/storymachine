//! Laboratorio: combates por bandos. Las tiradas, los críticos y los estados los resuelve `combat`;
//! aquí se decide qué hace cada uno en su turno y se cuentan los resultados.
use crate::{combat::{int, round_half, Attack, Combat, Effect, Fighter}, dice::{challenge, roll, Rng}, docs::STATS, err, Res};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;

mod momento;
use momento::*;

/// Lo que el laboratorio entiende de una habilidad activa.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Skill {
    /// `hueco`: regular, menor o defensiva. `cd` 0: sin recarga. `una`: una vez por combate.
    pub name: String, pub hueco: String, pub cd: i64, pub una: bool,
    /// Ataque: con qué estadística (vacío: el suyo normal), dados extra, golpes, objetivos y tipo de daño (al azar si hay varios).
    pub golpes: i64, pub stat: String, pub extra: String, pub sin_bonos: bool, pub objetivos: i64, pub tipos: Vec<String>, pub alcance: Option<(i64, i64)>, pub pct: i64, pub sin_defensa: bool, pub inesquivable: bool,
    /// Al impactar: estados, parte del daño que cura y metros que empuja. `todos`: solo si aciertan todos los golpes.
    pub al_impactar: Vec<Effect>, pub todos: bool, pub roba_pct: i64, pub roba_grupo: bool, pub empuja: i64,
    /// Estados sin tirada (sobre sí, su grupo o los enemigos) y enemigos a los que llega.
    pub propio: Vec<Effect>, pub grupo: Vec<Effect>, pub enemigos: Vec<Effect>, pub alcanza: i64,
    /// Tirada previa contra una estadística del objetivo.
    pub tira: String, pub contra: String,
    pub cura: String, pub cura_grupo: bool, pub escudo: String, pub escudo_grupo: bool, pub limpia: bool,
    /// `uno`: `grupo`, cura, escudo y limpieza van a un solo aliado, el que más lo aproveche (`otro`: nunca a sí mismo).
    /// `solo`: la cura es para sí. `azar_pct`: qué parte de la cura sale, a suertes. `cerca`: metros a los que llega la limpieza.
    pub uno: bool, pub otro: bool, pub solo: bool, pub azar_pct: Vec<i64>, pub cerca: i64, pub limpia_dano: bool,
    /// `marca`: lo de `grupo` solo vale contra el enemigo elegido. `manda`: un aliado ataca en el acto.
    /// Turnos de recarga que quita, turnos que alarga una mejora, vida con que levanta a un caído y vida máxima que gana.
    pub marca: bool, pub manda: bool, pub enfria: i64, pub alarga: i64, pub revive_pct: i64, pub vida_pct: i64,
    /// Exige más estadística que el objetivo; vida que cuesta; turnos que prepara antes de soltar el ataque.
    pub mayor: String, pub coste_pct: f64, pub prepara: i64, pub en_el_aire: bool,
    /// Parte del daño que llega a los objetivos que no son el primero; permite otra acción regular este turno.
    pub segundo_pct: i64, pub otra: bool,
    /// Defensivas: evita, refleja, aguanta, cubre, contraataca (siempre) o castiga (solo si el ataque no le hizo daño).
    pub defensa: String,
    /// Sigilo: `oculta` esconde (`tras_atacar` o `total`), `no_rompe` pega sin salir de él, `pide_sigilo` exige estar escondido.
    /// `se_defiende`: aunque salga del sigilo, el rival se defiende. `si_sangra`: dados de más contra quien sangra.
    pub oculta: String, pub no_rompe: bool, pub pide_sigilo: bool, pub se_defiende: bool, pub si_sangra: String,
    /// Cuándo quiere el autor que se use, clase de la que viene, usos por combate y si es algo que se consume.
    pub cuando: String, pub clase: String, pub usos: i64, pub consumible: bool,
    /// Se hace antes del primer turno sin gastar acción; no puede apuntar a su presa; todos sus golpes salen del sigilo.
    pub inicio: bool, pub otro_marcado: bool, pub acecha: bool,
    /// Dados para los golpes siguientes si uno es crítico, dados para el próximo ataque por cada enemigo alcanzado y si los estados piden crítico.
    pub si_critico: String, pub por_impacto: String, pub solo_critico: bool,
    /// Turnos que alarga el sangrado, o todo lo malo que llevan los rivales; flechas que deja en el aire; trae a un aliado a su lado.
    pub sangra_mas: i64, pub prolonga: i64, pub flechas: i64, pub trae: bool,
    /// La recarga empieza cuando se rompe su sobrearmadura; no defiende hasta su próximo turno.
    pub al_romper: bool, pub quieto: bool,
}
/// Lo que cambia esconderse y descubrir a quien se esconde.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Stealth {
    /// Puede esconderse; aunque no haya dónde; como acción menor. Ventaja (en negativo, desventaja), dados y fijo que suma a la tirada.
    pub entra: bool, pub siempre: bool, pub menor: bool, pub ventaja: i64, pub bono: String, pub mas: i64,
    /// Dificultad propia, turnos que cambia la espera, recarga propia y entradas tras las que la siguiente sale sola.
    pub dif: i64, pub espera: i64, pub recarga: i64, pub gratis: i64,
    /// Escondido: dificultad de más para encontrarlo, dados que resta a quien lo busca, vida por turno, dados y tipo de su golpe.
    pub oculto: i64, pub oculto_dado: String, pub cura: i64, pub golpe: String, pub tipo: String,
    /// Los golpes desde sigilo contra él no tienen ventaja ninguna.
    pub centinela: bool,
    /// Al buscar: ventaja, dados, fijo, si puede usar Destreza, otras estadísticas cuyos puntos suma («Arcano+Destreza»), recarga si lo hace como acción menor, metros en los que nadie se le esconde y gritos que descubren a 2 m.
    pub ve_ventaja: i64, pub ve_bono: String, pub ve_mas: i64, pub ve_destreza: bool, pub ve_stat: String, pub ve_menor: i64, pub ve_cerca: i64, pub eco: i64,
}
/// Rasgos que siempre están activos y no caben en un estado.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Traits {
    pub primero: bool, pub sacrificio_libre: bool, pub sacrificio_extra: String,
    /// Dado de más en ataques de Arcano y defensa contra el rival que se marque como «Pacto Quebrado».
    pub pacto: String,
    pub regenera: i64, pub cada: i64, pub escudo: String,
    pub doble: String, pub critico_estado: Option<Effect>, pub impacto_estado: Option<Effect>, pub critico_dado: String,
    /// Por cada 25 % de vida perdida: dados y estadística (vacía: cualquiera).
    pub furia: String, pub furia_stat: String, pub furia_max: i64, pub grito: bool,
    /// Turnos que resiste con 1 de vida.
    pub resiste: i64,
    /// Al recibir un golpe cercano, 1d10 desde este número paraliza.
    pub descarga: i64, pub contraataca: bool,
    /// Suma o resta al daño recibido según el tipo.
    pub ante: BTreeMap<String, i64>,
    /// Dado por cada acierto y tope: en defensa o en ataque.
    pub racha_defensa: (String, i64), pub racha_ataque: (String, i64),
    /// Dado por cada ataque fallado contra él y tope, en ataque y en defensa.
    pub racha_fallo: (String, i64),
    pub cura_golpe: String, pub cura_habilidad: String, pub dolor: String, pub metro: (String, i64), pub sangre: i64, pub contra_magia: String, pub lejos: String,
    pub companero: (String, i64), pub mueve: i64,
    /// Daño extra contra quien sangra, Destreza también cuerpo a cuerpo y tipos cuyos estados no le afectan.
    pub remate: i64, pub cac: bool, pub inmune: Vec<String>,
    /// Al curar: sobrearmadura para el curado, vida para sí (una vez por turno) y % de más a quien está bajo de la mitad.
    pub escudo_cura: String, pub cura_propia: String, pub cura_baja: i64,
    /// Resistir estados (%), tipo de daño que sale a veces, dado por estado puesto al rival y por turno acechando sin atacar.
    pub resiste_pct: i64, pub tipo_azar: (String, i64), pub marea: (String, i64), pub acecho: (String, i64),
    /// Vida que recupera si no ataca, golpes que saltan escudos, vida con que vuelve tras caer y dado por derrotado.
    pub descanso: i64, pub ciclope: bool, pub corazon_pct: i64, pub botin: (String, i64),
    pub iniciativa: i64, pub iniciativa_grupo: i64, pub imponente: bool, pub reduce: i64,
    pub sigilo: Stealth,
    /// Bonos con condición, respuestas, plazos de estados y lo que lleva mientras está malherido.
    pub bonos: Vec<Bono>, pub al: Vec<Al>, pub plazos: Vec<Plazo>, pub mientras: Vec<Mientras>,
    /// Turnos que duran de más sus mejoras; clases de estado que no le afectan o cuyo daño le hace la mitad; los de estadística le quitan el doble.
    pub mejoras: i64, pub inmune_a: Vec<String>, pub mitades: Vec<String>, pub degenera: bool,
    /// Cuánto más o menos lo buscan los rivales, solo las criaturas o mientras pase de esa vida (%); él no mira prioridades.
    pub prioridad: i64, pub prioridad_bestias: i64, pub llama: i64, pub sin_prioridad: bool,
    /// Suma a los desafíos y turnos que cambian las recargas de las acciones comunes.
    pub desafio: i64, pub recargas: BTreeMap<String, i64>,
    /// Metros de más al andar, solo en su primer turno o al alejarse (multiplica); alejarse con la acción menor; escapar desde más cerca o más fácil; nadie huye de él.
    pub paso: i64, pub arranque: i64, pub aleja: i64, pub aleja_menor: bool, pub escapa: i64, pub escapa_facil: i64, pub rastrea: bool, pub madriguera: bool,
    pub escaramuzas: Vec<String>,
    /// Daño de más o de menos (%) según el tipo; la mitad de lo que le hagan con un ataque de sacrificio.
    pub ante_pct: BTreeMap<String, i64>, pub medio_sacrificio: bool,
    /// Pifias que repite al atacar y al defender, dados de defensa de una sola vez y mínimos de sus dados.
    pub repite_pifia: i64, pub repite_defensa: i64, pub salva: String, pub minimo: i64, pub minimo_defensa: i64,
    /// Críticos que recibe como golpes normales; queda con 1 de vida una vez; tino al esquivar (dados, fijo y ventaja).
    pub frena_critico: i64, pub fenix: bool, pub esquiva_bono: String, pub esquiva_mas: i64, pub esquiva_ventaja: i64,
    /// Un esquive crítico devuelve los golpes a distancia; defenderse del todo no le impide atacar; estadísticas con las que también puede defender.
    pub devuelve: bool, pub absoluta_ataca: bool, pub defiende_con: Vec<String>,
    /// Con un 4 en 1d4 el golpe va a otro aliado; dado para los suyos mientras toca; puede proteger a quien tiene al lado.
    pub aroma: bool, pub recita: String, pub protector: bool,
    /// Lo que suman todas sus curas y solo la primera; sacrificio sin recarga bajo la mitad de la vida; metros de más de alcance.
    pub cura_extra: String, pub cura_primera: String, pub bajo_sacrificio: bool, pub alcance: i64,
    /// Devuelve una vez un estado a quien lo puso; dado desde el que un golpe oculto no lo descubre.
    pub espejo: bool, pub sigue_oculto: i64,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Strike { pub name: String, pub stat: String, pub extra: String, pub kind: String }
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Member {
    pub fighter: Fighter, pub ataques: Vec<Strike>, pub habilidades: Vec<Skill>, pub rasgos: Traits, pub estados: Vec<Effect>,
    /// Criatura en autocacería: 1d2 decide el tipo de ataque y sus habilidades salen en cuanto sirven.
    pub auto: bool, pub grupo: String,
    /// Criatura (no esquiva ni ataca en sacrificio por su cuenta), clase principal y cómo quiere el autor que pelee.
    pub bestia: bool, pub clase: String, pub trato: Trato,
}
#[derive(Clone, Default)]
struct Side { dealt: i64, taken: i64, healed: i64, kills: i64, used: BTreeMap<String, usize>, rolls: [usize; 2], with: BTreeMap<String, usize>,
    /// Con qué hizo el daño; golpes que dio, que hicieron daño y críticos; ataques que esquivó; mayor golpe y veces que huyó.
    by: BTreeMap<String, i64>, tries: usize, lands: usize, crits: usize, dodges: usize, top: i64, fled: usize }
/// Escondido: su tirada, turnos que lleva, turnos que le quedan (0: hasta que ataque), si atacar no lo descubre y si ya atacó así.
#[derive(Clone, Default)]
struct Hid { roll: i64, turns: i64, left: i64, firm: bool, loud: bool }
#[derive(Clone, Default)]
struct Live { hid: Option<Hid>, hides: i64, cries: i64, quiet: bool, mark: Option<usize>, ready: BTreeMap<usize, i64>, streak: BTreeMap<(usize, u8), i64>, stand: Option<i64>, stood: bool, charge: Option<(i64, usize)>, pain: bool, turns: i64, again: bool, sap: bool, struck: bool, hold: bool, heart: bool, prey: Option<(usize, i64)>, beaten: i64 }

/// Rachas: aciertos seguidos al atacar, aciertos que dan defensa y ataques fallados en su contra.
const HIT: u8 = 0; const WARD: u8 = 1; const MISS: u8 = 2;

fn mv(e: &str, look: &dyn Fn(&str) -> (f64, f64)) -> (f64, f64) {
    let (mut m, mut v) = (0.0, 0.0);
    for (k, t) in e.split_inclusive(['+', '-']).scan(1.0, |sg, t| { let now = *sg; *sg = if t.ends_with('-') { -1.0 } else { 1.0 }; Some((now, t.trim_end_matches(['+', '-']).trim())) }) {
        if t.is_empty() { continue; }
        if let Ok(x) = t.parse::<f64>() { m += k * x; continue; }
        if let Some((n, f)) = t.split_once('d') { if let Ok(f) = f.parse::<f64>() { let n = n.parse::<f64>().unwrap_or(1.0); m += k * n * (f + 1.0) / 2.0; v += n * (f * f - 1.0) / 12.0; continue; } let (a, b) = look(f); m += k * a; v += b; continue; }
        let (a, b) = look(t); m += k * a; v += b;
    }
    (m, v)
}
/// Aproximación normal: P(X>0) y la media de lo que pasa de cero.
fn above(m: f64, v: f64) -> (f64, f64) {
    let sd = v.max(0.25).sqrt();
    let z = m / sd;
    let phi = (-z * z / 2.0).exp() * 0.398_942_28;
    let t = 1.0 / (1.0 + 0.231_641_9 * z.abs());
    let tail = phi * t * (0.319_381_53 + t * (-0.356_563_782 + t * (1.781_477_937 + t * (-1.821_255_978 + t * 1.330_274_429))));
    let p = if z >= 0.0 { 1.0 - tail } else { tail };
    (p, m * p + sd * phi)
}
#[derive(Clone, Copy, Default)]
struct Est { e: f64, hit: f64, kill: f64 }
#[derive(Clone)]
enum Do { Hit(usize), Skill(usize), Sacrifice(usize), Hide, Seek(usize) }
#[derive(Clone)]
struct Plan { what: Do, to: Vec<usize>, walk: i64, value: f64 }

/// Lo que la estimación pregunta sin parar a las reglas, leído una sola vez.
struct Known { kinds: Vec<(String, bool, bool, i64, i64)>, reach: Vec<(i64, i64)>, limit: i64, plain: Vec<bool>, hide: i64 }
impl Known {
    fn new(m: &[Member], r: &Value, hide: i64) -> Self {
        Known { hide, kinds: r["tipos_de_dano"].as_object().into_iter().flatten().map(|(k, t)| (k.clone(), t["ignora_defensa"] == true, t["ignora_fijos"] == true, int(t, "/ignora_const_pct", 0), int(t, "/multiplica_vs_anomalo", 1))).collect(),
            reach: STATS.iter().map(|s| (int(r, &format!("/combate/rangos/{s}/0"), 0), int(r, &format!("/combate/rangos/{s}/1"), 1))).collect(), limit: int(r, "/combate/limite_metros", 5),
            plain: m.iter().map(|x| { let t = &x.rasgos; t.furia.is_empty() && !t.grito && t.metro.1 == 0 && t.remate == 0 && t.sangre == 0 && t.racha_ataque.1 == 0 && t.racha_fallo.1 == 0 && t.companero.1 == 0 && t.racha_defensa.1 == 0 && t.dolor.is_empty() && t.contra_magia.is_empty() && t.lejos.is_empty() && t.marea.1 == 0 && t.acecho.1 == 0 && t.botin.1 == 0 && t.bonos.is_empty() }).collect() }
    }
}
struct Battle<'a> { k: &'a Known, c: Combat, m: &'a [Member], live: Vec<Live>, memos: Vec<Memo>, out: Vec<Side>, r: &'a Value, threat: Vec<f64>, weighed: i64,
    /// Nombre de lo que se está usando y vida de cada bando al acabar cada ronda.
    cause: String, curve: Vec<[i64; 2]> }

impl Battle<'_> {
    fn f(&self, i: usize) -> &Fighter { &self.c.fighters[i] }
    /// `Combat` ordena por iniciativa: el id lleva la posición original.
    fn who(&self, i: usize) -> usize { self.f(i).id.parse().unwrap_or(0) }
    fn mem(&self, i: usize) -> &Member { &self.m[self.who(i)] }
    /// Rivales a los que puede atacar o afectar: a quien está escondido no le llega nada hasta que lo encuentran.
    fn seen(&self, i: usize) -> Vec<usize> { self.foes(i).into_iter().filter(|t| !self.hidden(*t)).collect() }
    /// Los de su bando a los que puede ir a parar un golpe: nadie golpea a quien no ve.
    fn in_view(&self, i: usize) -> Vec<usize> { self.allies(i).into_iter().filter(|t| !self.hidden(*t)).collect() }
    fn foes(&self, i: usize) -> Vec<usize> { (0..self.c.fighters.len()).filter(|j| self.f(*j).side != self.f(i).side && self.f(*j).active()).collect() }
    fn allies(&self, i: usize) -> Vec<usize> { (0..self.c.fighters.len()).filter(|j| self.f(*j).side == self.f(i).side && self.f(*j).active()).collect() }
    fn dist(&self, i: usize, t: usize) -> i64 { (self.f(i).pos - self.f(t).pos).abs() }
    fn throw(&mut self, i: usize, e: &str) -> i64 {
        if e.is_empty() { return 0; }
        let f = self.c.fighters[i].clone();
        roll(e, &|x| Some((f.faces(x), f.fixed(x))), &mut self.c.rng).ok().and_then(|v| v["total"].as_i64()).unwrap_or(0).max(0)
    }
    fn mean(&self, i: usize, e: &str) -> f64 { mv(e, &|x| die_mv(self.f(i), x)).0 }

    /// Dados que dependen del momento: furia, rachas, distancia, sangrado.
    fn moment(&self, i: usize, t: usize, stat: &str) -> String {
        let dark = if self.sneaks(i, t) { self.ambush(i) } else { String::new() };
        if self.k.plain[self.who(i)] { return dark; }
        let (tr, f, d) = (&self.mem(i).rasgos, self.f(i), self.dist(i, t));
        let mut out: Vec<String> = if dark.is_empty() { vec![] } else { vec![dark] };
        let lost = (f.hp_max - f.hp) * 4 / f.hp_max.max(1);
        if lost > 0 && !tr.furia.is_empty() && (tr.furia_stat.is_empty() || tr.furia_stat == stat) { out.extend(std::iter::repeat_n(tr.furia.clone(), if tr.furia_max > 0 { lost.min(tr.furia_max) } else { lost } as usize)); }
        if tr.grito && f.hp * 2 < f.hp_max && d <= 1 { out.push("1dDestreza".into()); }
        if tr.metro.1 > 0 { let k = d.min(tr.metro.1); if k > 0 { out.push(format!("{k}{}", tr.metro.0)); } }
        if tr.remate > 0 && self.f(t).effects.iter().any(|e| e.nombre == "Sangrando") { out.push(tr.remate.to_string()); }
        if tr.sangre > 0 { let k = self.foes(i).iter().filter(|x| self.f(**x).effects.iter().any(|e| e.nombre == "Sangrando")).count() as i64; if k > 0 { out.push((k * tr.sangre).min(15).to_string()); } }
        for (n, x) in [(HIT, &tr.racha_ataque), (MISS, &tr.racha_fallo)] { if x.1 > 0 { if let Some(k) = self.live[self.who(i)].streak.get(&(self.who(t), n)) { out.push(format!("{}{}", k.min(&x.1), x.0)); } } }
        if tr.marea.1 > 0 { let k = self.afflicted(i, t).min(tr.marea.1); if k > 0 { out.push(format!("{k}{}", tr.marea.0)); } }
        if tr.botin.1 > 0 { let k = self.live[self.who(i)].beaten.min(tr.botin.1); if k > 0 { out.push(format!("{k}{}", tr.botin.0)); } }
        if let Some((_, k)) = self.live[self.who(i)].prey.filter(|p| tr.acecho.1 > 0 && p.0 == self.who(t) && p.1 > 0) { out.push(format!("{k}{}", tr.acecho.0)); }
        if tr.companero.1 > 0 { let k = (self.allies(i).iter().filter(|x| **x != i && self.mem(**x).grupo == self.mem(i).grupo).count() as i64).min(tr.companero.1); if k > 0 { out.push(format!("{k}{}", tr.companero.0)); } }
        self.when(i, t, En::Ataque, stat, &mut out);
        out.join("+")
    }
    /// Estados que `i` mantiene sobre `t`.
    fn afflicted(&self, i: usize, t: usize) -> i64 { self.f(t).effects.iter().filter(|e| harmful(e) && e.de == self.f(i).id).count() as i64 }
    /// Lo que el defensor suma por sus rasgos.
    fn guard(&self, i: usize, t: usize, stat: &str) -> String {
        if self.k.plain[self.who(t)] { return String::new(); }
        let tr = &self.mem(t).rasgos;
        let mut out = vec![];
        for (n, x) in [(WARD, &tr.racha_defensa), (MISS, &tr.racha_fallo)] { if x.1 > 0 { if let Some(k) = self.live[self.who(t)].streak.get(&(self.who(i), n)) { out.push(format!("{}{}", k.min(&x.1), x.0)); } } }
        if tr.marea.1 > 0 { let k = self.afflicted(t, i).min(tr.marea.1); if k > 0 { out.push(format!("{k}{}", tr.marea.0)); } }
        if self.live[self.who(t)].pain && !tr.dolor.is_empty() { out.push(tr.dolor.clone()); }
        if stat == "Arcano" && !tr.contra_magia.is_empty() { out.push(tr.contra_magia.clone()); }
        if self.dist(i, t) >= 3 && !tr.lejos.is_empty() { out.push(tr.lejos.clone()); }
        self.when(t, i, En::Defensa, stat, &mut out);
        out.join("+")
    }

    #[allow(clippy::too_many_arguments)]
    fn est(&self, i: usize, t: usize, stat: &str, extra: &str, plain: bool, open: bool, kind: &str, cap: bool) -> Est { self.est_as(i, t, stat, extra, plain, open || self.sneaks(i, t), kind, cap) }
    #[allow(clippy::too_many_arguments)]
    fn est_as(&self, i: usize, t: usize, stat: &str, extra: &str, plain: bool, open: bool, kind: &str, cap: bool) -> Est {
        let (a, d) = (self.f(i), self.f(t));
        let (_, open_ty, raw, pierce, anom) = self.k.kinds.iter().find(|k| k.0 == kind).map_or(("", false, false, 0, 1), |k| (k.0.as_str(), k.1, k.2, k.3, k.4));
        let (mut m, mut v) = { let (n, f) = (a.dice_n(stat) as f64, a.faces(stat) as f64); (n * (f + 1.0) / 2.0 + if plain { 0.0 } else { a.fixed(stat) as f64 }, n * (f * f - 1.0) / 12.0) };
        let look = |x: &str| if x == "x" { let f = a.faces(stat) as f64; ((f + 1.0) / 2.0, (f * f - 1.0) / 12.0) } else { die_mv(a, x) };
        let mut add = |e: &str, sg: f64| if !e.is_empty() { let (x, y) = mv(e, &look); m += sg * x; v += y; };
        let bare = a.effects.iter().any(|e| e.desarma);
        if !bare { add(extra, 1.0); }
        add(&self.moment(i, t, stat), 1.0);
        if !plain { add(&a.atk_extra, 1.0); add(a.dice.get(stat).map_or("", String::as_str), 1.0); }
        let mut more = 100;
        for e in a.effects.iter().filter(|e| (e.con.is_empty() || e.con == stat) && (e.contra.is_empty() || e.contra == d.id) && (e.salvo.is_empty() || e.salvo != d.id)) { add(&e.ataque, 1.0); add(&e.menos_ataque, -1.0); more += e.dano_pct; }
        let open = open || open_ty || (d.armor > 0 && !(self.mem(i).rasgos.ciclope && a.stat("Fuerza") > d.stat("Constitución"))) || d.effects.iter().any(|e| e.vendido || e.sin_defensa);
        if !open {
            let with = self.shield_stat(t);
            let (n, f) = (d.dice_n(with) as f64, d.faces(with) as f64);
            let look = |x: &str| if x == "x" { let f = d.faces("Constitución") as f64; ((f + 1.0) / 2.0, (f * f - 1.0) / 12.0) } else { die_mv(d, x) };
            let (mut dm, mut dv) = (n * (f + 1.0) / 2.0 * (100 - pierce) as f64 / 100.0 + if raw { 0.0 } else { d.fixed(with) as f64 }, n * (f * f - 1.0) / 12.0);
            for (e, sg) in [(d.def_extra.as_str(), 1.0), (self.guard(i, t, stat).as_str(), 1.0)].into_iter().chain(d.effects.iter().filter(|e| (e.contra.is_empty() || e.contra == a.id) && (e.salvo.is_empty() || e.salvo != a.id)).flat_map(|e| [(e.defensa.as_str(), 1.0), (e.menos_defensa.as_str(), -1.0)])) { if !e.is_empty() { let (x, y) = mv(e, &look); dm += sg * x; dv += y; } }
            let cut = (100 - d.effects.iter().map(|e| e.defensa_pct).max().unwrap_or(0)) as f64 / 100.0;
            m -= dm * cut; v += dv * cut * cut;
        }
        let eye = self.mem(i).rasgos.ciclope && a.stat("Fuerza") > d.stat("Constitución");
        let through = eye || a.effects.iter().any(|e| e.ignora_reduccion && (e.con.is_empty() || e.con == stat));
        let less = if through { 0 } else { d.effects.iter().map(|e| e.reduce_pct).sum::<i64>().min(90) };
        let armor = if eye { 0 } else { d.armor };
        let k = more.max(0) as f64 / 100.0 * (100 - less) as f64 / 100.0 * 1.06 * if d.anomalous { anom as f64 } else { 1.0 };
        let (hit, e) = above(m, v);
        let flat = if through { 0 } else { d.reduce + d.effects.iter().map(|e| e.reduce).sum::<i64>() + self.plus(t, i, En::Reduce, stat) };
        let more = self.traits(t).ante_pct.get(kind).copied().unwrap_or(0);
        let e = (e * k * (100 + more) as f64 / 100.0 - flat as f64 * hit).max(0.0);
        let life = (if armor > 0 { armor } else { d.hp }) as f64;
        let kill = if armor > 0 { 0.0 } else { above(m - life / k.max(0.01), v).0 };
        Est { e: if cap { e.min(life) + (e - life).max(0.0) * 0.05 } else { e }, hit, kill }
    }
    /// Con qué se defiende: Constitución, salvo que pueda usar otra que tenga más alta.
    fn shield_stat(&self, t: usize) -> &str {
        let l = &self.traits(t).defiende_con;
        if l.is_empty() { return "Constitución"; }
        let f = self.f(t); let v = |s: &str| f.dice_n(s) * (f.faces(s) + 1) / 2 + f.fixed(s);
        l.iter().map(String::as_str).chain(["Constitución"]).max_by_key(|s| v(s)).unwrap_or("Constitución")
    }
    fn reach(&self, i: usize, stat: &str) -> (i64, i64) { let (lo, hi) = STATS.iter().position(|x| *x == stat).map_or((0, 1), |k| self.k.reach[k]); (if stat == "Destreza" && self.mem(i).rasgos.cac { 0 } else { lo }, hi + self.mem(i).rasgos.alcance) }
    /// Su ataque de sacrificio no tiene recarga ahora.
    fn reckless(&self, i: usize) -> bool { let (t, f) = (&self.mem(i).rasgos, self.f(i)); t.sacrificio_libre || t.bajo_sacrificio && f.hp * 2 < f.hp_max }
    /// Metros hasta el objetivo si da un paso: 1 acerca, -1 aleja.
    fn after(&self, i: usize, t: usize, walk: i64) -> Option<i64> {
        if walk == 0 { return Some(self.dist(i, t)); }
        let e = self.foes(i).into_iter().min_by_key(|j| self.dist(i, *j))?;
        let (me, en, lim) = (self.f(i).pos, self.f(e).pos, self.k.limit);
        let toward = (en - me).signum();
        let new = if walk > 0 { me + toward } else { (me - if toward != 0 { toward } else if self.f(i).side == "A" { 1 } else { -1 }).clamp(-lim, lim) };
        (new != me).then(|| (new - self.f(t).pos).abs())
    }
    /// Objetivos a los que puede dirigir un ataque desde donde queda.
    fn targets(&self, i: usize, stat: &str, reach: Option<(i64, i64)>, area: bool, walk: i64) -> Vec<usize> {
        let (lo, hi) = reach.unwrap_or_else(|| self.reach(i, stat));
        let forced = self.f(i).effects.iter().find(|e| !e.obliga.is_empty()).and_then(|e| self.seen(i).into_iter().find(|j| self.f(*j).id == e.obliga));
        let mut l: Vec<usize> = self.seen(i).into_iter().filter(|t| self.after(i, *t, walk).is_some_and(|d| d <= hi && (area || d >= lo)))
            .filter(|t| stat == "Destreza" || !self.f(*t).effects.iter().any(|e| e.intocable)).filter(|t| area || forced.is_none_or(|x| x == *t)).collect();
        if !area && forced.is_none() {
            match self.patient(i) {
                Some((p, n, top)) if n >= top && l.contains(&p) => return vec![p],
                Some((p, n, top)) if n < top && l.len() > 1 => l.retain(|t| *t != p),
                _ => {}
            }
            self.prefer(i, &mut l);
        }
        l
    }
    /// Cuánto daño esperado por turno hace cada combatiente. En combates grandes se repasa entero una vez por ronda
    /// y, entre medias, solo el que actúa: apenas cambia y es lo más caro de calcular.
    fn weigh(&mut self) {
        if self.c.fighters.len() > 4 && self.weighed == self.c.round && self.threat.len() == self.c.fighters.len() {
            for i in 0..self.threat.len() { if !self.f(i).active() { self.threat[i] = 0.0; } else if i == self.c.turn || self.threat[i] == 0.0 { self.threat[i] = self.menace(i); } }
            return;
        }
        self.weighed = self.c.round;
        self.threat = (0..self.c.fighters.len()).map(|i| if self.f(i).active() { self.menace(i) } else { 0.0 }).collect();
    }
    fn menace(&self, i: usize) -> f64 {
        let f = self.foes(i);
        self.mem(i).ataques.iter().map(|s| f.iter().map(|t| self.est(i, *t, &s.stat, &s.extra, false, false, &s.kind, false).e).sum::<f64>() / f.len().max(1) as f64).fold(0.5, f64::max)
    }
    fn total(&self, l: &[usize]) -> f64 { l.iter().map(|x| self.threat[*x]).sum::<f64>().max(0.5) }
    /// Rondas que se espera que dure el combate todavía.
    fn left(&self, i: usize) -> f64 {
        let (a, b) = (self.allies(i), self.foes(i));
        let life = |l: &[usize]| l.iter().map(|x| (self.f(*x).hp + self.f(*x).armor) as f64).sum::<f64>();
        (life(&b) / self.total(&a)).min(life(&a) / self.total(&b)).clamp(1.0, 12.0)
    }
    /// Cuánto vale un punto de vida propia frente a uno de daño: lo que se pega por cada punto que se recibe.
    fn rate(&self, i: usize) -> f64 { (self.total(&self.allies(i)) / self.total(&self.foes(i))).clamp(0.7, 1.6) * self.care(i) }
    /// Daño que se espera que le llegue a cada uno del bando por ronda.
    fn press(&self, i: usize) -> f64 { self.total(&self.foes(i)) / self.allies(i).len().max(1) as f64 }
    /// Lo que vale una sobrearmadura. Al romperse absorbe el golpe entero, así que siempre para al menos uno.
    fn cover(&self, i: usize, t: usize, x: f64, left: f64) -> f64 {
        let (have, p) = (self.f(t).armor as f64, self.press(i));
        if x <= have || x <= 0.0 || self.f(t).cds.contains_key("sobrearmadura") { 0.0 } else if have > 0.0 { (x - have) * 0.5 } else { x.min(left * p).max(p * 0.8) }
    }
    /// Lo que vale curar `x` a `t`, con lo que añaden los rasgos de quien cura y las auras de quien recibe.
    fn aid(&self, i: usize, t: usize, x: f64, left: f64) -> f64 {
        let (f, tr, want) = (self.f(t), &self.mem(i).rasgos, self.trato(i));
        if want.cura_desde > 0 && f.hp * 100 > f.hp_max * want.cura_desde { return 0.0; }
        let mut x = if want.estilo == "apoyo" { 1.4 } else { 1.0 } * x + f.effects.iter().filter(|e| !e.cura_mas.is_empty()).map(|e| self.mean(i, &e.cura_mas)).sum::<f64>();
        if tr.cura_baja > 0 && f.hp * 2 < f.hp_max { x *= 1.0 + tr.cura_baja as f64 / 100.0; }
        x.min((f.hp_max - f.hp) as f64) * if f.hp * 3 < f.hp_max { 1.3 } else { 1.0 }
            + if tr.escudo_cura.is_empty() || t == i || f.armor > 0 { 0.0 } else { self.cover(i, t, self.mean(i, &tr.escudo_cura), left) }
            + if tr.cura_propia.is_empty() || t == i || self.live[self.who(i)].sap { 0.0 } else { self.mean(i, &tr.cura_propia).min((self.f(i).hp_max - self.f(i).hp) as f64) }
    }
    /// El estado con las cifras que dependen de quien lo recibe ya resueltas.
    fn fit(&self, t: usize, e: &Effect) -> Effect {
        let mut e = e.clone();
        if e.defensa.contains("Constitución/3") { e.defensa = e.defensa.replace("Constitución/3", &(self.f(t).faces("Constitución") / 3).max(1).to_string()); }
        e
    }
    fn worth(&self, t: usize, e: Est) -> f64 { e.e + e.kill * self.threat[t] * 1.5 }
    /// La estrategia de marcar a uno y pegar a otro: a quién tiene marcado, cuántas cargas lleva y cuántas caben.
    /// Solo con más de un rival a la vista, y no si se le ha pedido un rival concreto o el marcado está a punto de caer.
    fn patient(&self, i: usize) -> Option<(usize, i64, i64)> {
        let (top, want) = (self.traits(i).acecho.1, self.trato(i));
        if top <= 0 || want.marca == "libre" || want.objetivo.starts_with('=') { return None; }
        let (who, n) = self.live[self.who(i)].prey?;
        let l = self.seen(i);
        let t = l.iter().copied().find(|t| self.who(*t) == who)?;
        (l.len() > 1 && self.f(t).hp * 5 > self.f(t).hp_max).then_some((t, n.max(0), top))
    }
    /// Su habilidad de un solo objetivo que más daño haría al marcado: se guarda para cuando estén todas las cargas.
    fn saved(&self, i: usize, prey: usize) -> Option<usize> {
        let power = |s: &Skill| { let (st, ex, ki) = self.swing(i, s); self.est_as(i, prey, &st, &ex, s.sin_bonos, s.sin_defensa, &ki, true).e * s.golpes as f64 * if s.pct > 0 { s.pct as f64 / 100.0 } else { 1.0 } };
        self.mem(i).habilidades.iter().enumerate().filter(|(k, s)| s.golpes > 0 && s.objetivos <= 1 && s.hueco != "defensiva" && self.live[self.who(i)].ready.get(k).is_none_or(|v| *v < 900)).max_by(|a, b| power(a.1).total_cmp(&power(b.1))).map(|x| x.0)
    }
    /// Lo que pesa elegir a `t`: la prioridad que atrae, y dejar crecer a la presa marcada si hay otro a quien pegar.
    fn taste(&self, i: usize, t: usize) -> f64 {
        if let Some((p, n, top)) = self.patient(i) { return self.draw(i, t) * if p != t { 1.0 } else if n >= top { 2.0 } else { 0.1 }; }
        let top = self.traits(i).acecho.1;
        let wait = self.live[self.who(i)].prey.filter(|p| top > 0 && p.0 == self.who(t) && p.1 < top && self.f(t).hp * 3 > self.f(t).hp_max && self.foes(i).iter().any(|x| *x != t && !self.hidden(*x)));
        self.draw(i, t) * wait.map_or(1.0, |p| 1.0 - 0.12 * (top - p.1.max(0)) as f64)
    }
    /// Lo que cuesta o gusta dar un paso antes de pegar.
    fn stroll(&self, i: usize, t: usize, w: i64, reach: (i64, i64)) -> f64 {
        if w == 0 { return 0.0; }
        let far = match self.trato(i).distancia.as_str() { "lejos" => true, "cerca" => false, _ => reach.0 > 0 };
        if w < 0 && far && self.after(i, t, w).is_some_and(|d| d <= reach.1) { 0.4 } else { -0.3 }
    }

    /// Lo que vale poner un estado, en daño equivalente. `mine`: es a favor de quien lo lleva.
    fn state_value(&self, i: usize, t: usize, e: &Effect, left: f64) -> f64 {
        let f = self.f(t);
        // Repetirlo no suma, salvo que apuntara a alguien que ya cayó.
        if f.effects.iter().any(|x| x.nombre == e.nombre && (x.contra.is_empty() || self.c.fighters.iter().any(|y| y.id == x.contra && y.active()))) { return 0.0; }
        let e = &self.fit(t, e);
        let turns = if e.turnos > 0 { (e.turnos as f64).min(left) } else { 1.0 };
        let th = self.threat[t];
        let foes = self.foes(t);
        let press = self.total(&foes) / self.allies(t).len().max(1) as f64;
        let mean = |x: &str| if x.is_empty() { 0.0 } else { let s = if e.con.is_empty() { "Fuerza" } else { &e.con }; mv(x, &|y| if y == "x" { ((f.faces(s) + 1) as f64 / 2.0, 0.0) } else { die_mv(f, y) }).0 };
        let hits = if e.usos > 0 { (e.usos as f64).min(turns) } else { turns };
        let usable = e.con.is_empty() || self.mem(t).ataques.iter().any(|s| s.stat == e.con);
        let mut v = 0.0;
        if usable { v += mean(&e.ataque) * hits * 0.8; v += th * e.dano_pct as f64 / 100.0 * hits; if e.critico_pct > 0 { v += th * 0.06 * hits; } if !e.tipo.is_empty() && e.tipo != "Normal" { v += th * 0.12 * hits; } }
        let miss = (f.hp_max - f.hp) as f64;
        let mut safe = mean(&e.defensa).min(press) * turns * 0.8 + press * e.reduce_pct as f64 / 100.0 * turns + (mean(&e.cura) * turns).min(miss + press * (turns - 1.0).max(0.0) * 0.7);
        if e.evita { safe += press * 0.8; }
        if !e.cura_mas.is_empty() { safe += (mean(&e.cura_mas) * turns * 0.4).min(miss + press * turns * 0.3); }
        v += safe * self.rate(t);
        if usable && e.area { v += th * (foes.len() as f64 - 1.0).max(0.0) * 0.8; }
        if usable && e.repite { v += th * 0.25; }
        if usable && e.ignora_reduccion { v += hits * foes.iter().map(|x| self.f(*x).reduce as f64 + th * self.f(*x).effects.iter().map(|y| y.reduce_pct).sum::<i64>().min(90) as f64 / 100.0).fold(0.0, f64::max); }
        if usable && !e.aplica.is_empty() { if let Some(x) = foes.iter().copied().max_by(|a, b| self.threat[*a].total_cmp(&self.threat[*b])) { v += 0.7 * hits.min(2.0) * e.aplica.iter().map(|y| self.state_value(i, x, y, left)).sum::<f64>().max(0.0); } }
        if e.ignora_fijos { v += hits * foes.iter().map(|x| self.f(*x).fixed("Constitución") as f64).fold(0.0, f64::max).min(th * 2.0) * 0.6; }
        if f.side == self.f(i).side { return v; }
        // En un enemigo, lo que le perjudica cuenta a favor de quien lo aplica.
        let mut bad = mean(&e.dano) * turns + mean(&e.menos_ataque).min(th) * turns + mean(&e.menos_defensa) * turns * 0.8 * self.allies(i).len() as f64;
        if e.sin_atacar || e.sin_regular { bad += th * turns; } else if e.sin_menor { bad += th * 0.1 * turns; }
        if e.peor { bad += th * 0.35 * turns; }
        if e.vendido || e.sin_defensa { bad += self.total(&self.allies(i)).min(f.hp as f64) * 0.6; }
        bad += f.hp_max as f64 * e.vida_pct as f64 / 100.0 * turns + {
            // Bajar la Constitución ayuda a todo el bando; bajar otra solo estorba si es con la que pega.
            let guard = self.mean(t, "1dConstitución") * self.allies(i).len() as f64 * 0.8;
            let (hits_less, guard_less) = match e.stat.as_deref() { None => (1.0, 1.0), Some("Constitución") => (0.0, 1.0), Some(s) => (if self.best_strike(t).0 == s { 1.0 } else { 0.0 }, 0.0) };
            e.stat_pct as f64 / 100.0 * (hits_less * self.mean(t, &format!("1d{}", self.best_strike(t).0)).min(th * 1.5) + guard_less * guard) + e.defensa_pct as f64 / 100.0 * guard
        } * turns;
        if e.fuente { let team = self.allies(i); let need = team.iter().map(|x| (self.f(*x).hp_max - self.f(*x).hp) as f64 + self.press(i) * (turns - 1.0) * 0.6).sum::<f64>(); bad += (self.total(&team) * turns * 0.6).min(f.hp as f64).min(need) * self.rate(i); }
        if !e.obliga.is_empty() && self.allies(i).len() > 1 { bad += th * 0.25 * turns; }
        bad - v
    }

    fn walks(&self, i: usize) -> Vec<i64> {
        let f = self.f(i);
        if self.trato(i).distancia == "quieto" || f.effects.iter().any(|e| e.traba) { return vec![0]; }
        if f.used_minor || f.blocked(|e| e.sin_menor).is_some() { return vec![0]; }
        if f.blocked(|e| e.sin_alejar).is_some() { vec![0, 1] } else { vec![0, 1, -1] }
    }
    fn can(&self, i: usize, k: usize) -> bool {
        let (s, l) = (&self.mem(i).habilidades[k], &self.live[self.who(i)]);
        !l.ready.contains_key(&k) && self.timely(i, s) && (s.coste_pct <= 0.0 || self.f(i).hp as f64 > self.f(i).hp_max as f64 * (s.coste_pct + 25.0) / 100.0)
    }
    fn beats(&self, i: usize, t: usize, stat: &str) -> bool { stat.is_empty() || self.f(i).stat(stat) > self.f(t).stat(stat) }
    fn best_strike(&self, i: usize) -> (String, String, String) {
        let foes = self.foes(i);
        self.mem(i).ataques.iter().max_by(|a, b| { let v = |s: &Strike| foes.iter().map(|t| self.est(i, *t, &s.stat, &s.extra, false, false, &s.kind, false).e).sum::<f64>(); v(a).total_cmp(&v(b)) }).map(|s| (s.stat.clone(), s.extra.clone(), s.kind.clone())).unwrap_or(("Fuerza".into(), String::new(), "Normal".into()))
    }
    /// Estadística, dados y tipo con que pega una habilidad.
    fn swing(&self, i: usize, s: &Skill) -> (String, String, String) {
        let kind = s.tipos.first().cloned();
        if s.stat.is_empty() { let (a, b, c) = self.best_strike(i); return (a, join(&b, &s.extra), kind.unwrap_or(c)); }
        let own = self.mem(i).ataques.iter().find(|x| x.stat == s.stat).filter(|_| !s.sin_bonos);
        (s.stat.clone(), join(own.map_or("", |x| &x.extra), &s.extra), kind.or(own.map(|x| x.kind.clone())).unwrap_or("Normal".into()))
    }
    fn fallen(&self, i: usize) -> Vec<usize> { (0..self.c.fighters.len()).filter(|t| self.f(*t).side == self.f(i).side && self.f(*t).downed.is_some() && !self.f(*t).out).collect() }
    /// Lo que vale curar `x` a un caído: solo lo levanta si llega a la parte de su vida que piden las reglas.
    fn raise(&self, t: usize, x: f64) -> f64 { let f = self.f(t); let need = (f.hp_max as f64 / int(self.r, "/combate/caido/fraccion_cura", 3).max(1) as f64) - f.healed as f64; if x >= need { f.hp_max as f64 / 2.0 } else { x * 0.3 } }
    fn purges(s: &Skill, e: &Effect) -> bool { harmful(e) && e.turnos < 900 && (s.limpia || (s.limpia_dano && (e.vida_pct > 0 || !e.dano.is_empty()))) }
    /// Lo que vale quitarle a `t` lo malo que lleva.
    fn cleanse(&self, i: usize, t: usize, s: &Skill, left: f64) -> f64 {
        if s.cerca > 0 && self.dist(i, t) > s.cerca { return 0.0; }
        let (f, th) = (self.f(t), self.threat[t]);
        f.effects.iter().filter(|e| Self::purges(s, e)).map(|e| {
            let turns = (e.turnos as f64).min(left);
            (if e.sin_atacar || e.sin_regular { th * if t == i { (turns - 1.0).max(0.0) } else { turns } } else { 0.0 })
                + turns * (f.hp_max as f64 * e.vida_pct as f64 / 100.0 + self.mean(t, &e.dano) + self.mean(t, &e.menos_ataque).min(th) + self.mean(t, &e.menos_defensa).min(self.press(i)) + th * e.stat_pct as f64 / 100.0 + self.press(i) * e.defensa_pct as f64 / 200.0)
                + if e.peor || e.vendido || e.sin_defensa { th * 0.3 } else { 0.0 }
        }).sum()
    }
    /// A qué aliado le viene mejor una habilidad que solo alcanza a uno, y cuánto vale dársela.
    fn chosen(&self, i: usize, s: &Skill, left: f64) -> Option<(usize, f64)> {
        let (rate, x, y) = (self.rate(i), self.mean(i, &s.cura) * luck(s), self.mean(i, &s.escudo));
        self.allies(i).into_iter().filter(|t| !s.otro || *t != i).map(|t| (t, s.grupo.iter().map(|e| self.state_value(i, t, e, left)).sum::<f64>()
            + rate * (if s.cura.is_empty() { 0.0 } else { self.aid(i, t, x, left) } + self.cover(i, t, y, left)) + self.cleanse(i, t, s, left)))
            .chain(if s.cura.is_empty() { vec![] } else { self.fallen(i) }.into_iter().map(|t| (t, rate * self.raise(t, x)))).max_by(|a, b| a.1.total_cmp(&b.1))
    }
    /// El compañero que mejor aprovecha un ataque fuera de su turno.
    fn helper(&self, i: usize) -> Option<(usize, Plan)> {
        self.allies(i).into_iter().filter(|t| *t != i && self.f(*t).blocked(|e| e.sin_atacar || e.sin_regular).is_none())
            .filter_map(|t| self.strikes(t, None).into_iter().filter(|p| p.walk == 0 && matches!(p.what, Do::Hit(_))).max_by(|a, b| a.value.total_cmp(&b.value)).map(|p| (t, p))).max_by(|a, b| a.1.value.total_cmp(&b.1.value))
    }
    /// El aliado con más peso que espera la recarga de algo.
    fn cooling(&self, i: usize) -> Option<usize> { self.allies(i).into_iter().filter(|t| self.live[self.who(*t)].ready.values().any(|v| (2..900).contains(v))).max_by(|a, b| self.threat[*a].total_cmp(&self.threat[*b])) }
    /// Lo que se espera ganar con una habilidad ahora mismo, y a quién va.
    fn judge(&self, i: usize, k: usize, left: f64) -> Option<Plan> {
        let s = &self.mem(i).habilidades[k];
        if s.pide_sigilo && !self.hidden(i) { return None; }
        let prey_now = self.live[self.who(i)].prey.map(|p| p.0);
        let slow = self.patient(i).filter(|(_, n, top)| n < top);
        // En el último turno de carga se guarda el golpe fuerte. Guardarlo antes cuesta más de lo que da.
        if slow.is_some_and(|(p, n, top)| s.golpes > 0 && top - n == 1 && s.cd > 1 && self.saved(i, p) == Some(k)) { return None; }
        let mut best: Option<Plan> = None;
        let team = self.allies(i);
        // Efectos que no dependen de acertar.
        let mut base = if s.otra { self.threat[i] } else { 0.0 };
        let rate = self.rate(i);
        // Lo que solo vale contra el marcado se apunta al que más pega.
        let prey = if s.marca { Some(self.seen(i).into_iter().filter(|t| !s.otro_marcado || prey_now != Some(self.who(*t))).max_by(|a, b| self.threat[*a].total_cmp(&self.threat[*b]))?) } else { None };
        let share = prey.map_or(1.0, |t| self.threat[t] / self.total(&self.foes(i)));
        for e in &s.propio { base += self.state_value(i, i, e, left) * if s.marca { 0.8 } else { 1.0 }; }
        if s.uno { base += self.chosen(i, s, left)?.1; }
        else {
            for e in &s.grupo { base += team.iter().map(|t| self.state_value(i, *t, e, left)).sum::<f64>() * share; }
            if !s.cura.is_empty() {
                let x = self.mean(i, &s.cura) * luck(s);
                let fallen = self.fallen(i);
                base += rate * if s.solo { self.aid(i, i, x, left) } else if s.cura_grupo { team.iter().map(|t| self.aid(i, *t, x, left)).sum::<f64>() + fallen.iter().map(|t| self.raise(*t, x)).sum::<f64>() } else { team.iter().map(|t| self.aid(i, *t, x, left)).chain(fallen.iter().map(|t| self.raise(*t, x))).fold(0.0, f64::max) };
            }
            if !s.escudo.is_empty() { let x = self.mean(i, &s.escudo); base += rate * if s.escudo_grupo { team.iter().map(|t| self.cover(i, *t, x, left)).sum::<f64>() } else { self.cover(i, i, x, left) }; }
            if s.limpia || s.limpia_dano { base += team.iter().filter(|t| !s.solo || **t == i).map(|t| self.cleanse(i, *t, s, left)).sum::<f64>(); }
        }
        if s.oculta == "total" && !self.hidden(i) && !self.watched(i) && self.foes(i).iter().all(|t| self.beats(i, *t, &s.mayor)) { base += self.lurk(i, 13 + self.wit(i), left) * (1.0 + 0.7 * (left - 1.0).clamp(0.0, 2.0)); }
        if s.prolonga > 0 { base += self.seen(i).iter().filter(|t| self.beats(i, **t, &s.mayor)).map(|t| self.f(*t).effects.iter().filter(|e| harmful(e) && e.turnos < 900 && e.nombre != "Descubierto").map(|e| { let mut e = e.clone(); e.nombre.push('·'); e.turnos = s.prolonga; self.state_value(i, *t, &e, left) }).sum::<f64>()).sum::<f64>(); }
        if s.flechas > 0 { base += self.mean(i, "1dDestreza") * 0.45 * s.flechas as f64; if self.memo(i).arrows.0 > 0 { return None; } }
        if s.trae { let far = |t: usize| { let (lo, hi) = self.reach(t, &self.best_strike(t).0); let ok = |p: i64| self.foes(t).iter().any(|e| { let d = (self.f(*e).pos - p).abs(); d >= lo && d <= hi }); !ok(self.f(t).pos) && ok(self.f(i).pos) }; base += team.iter().filter(|t| **t != i && self.dist(i, **t) <= 3 && far(**t)).map(|t| self.threat[*t] * 0.7).fold(0.0, f64::max); }
        if s.manda { base += self.helper(i).map_or(0.0, |x| x.1.value); }
        if s.enfria > 0 { base += self.cooling(i).map_or(0.0, |t| self.threat[t] * 0.15); }
        if s.revive_pct > 0 { base += self.fallen(i).iter().map(|t| self.f(*t).hp_max as f64 * (0.35 + s.revive_pct as f64 / 100.0)).fold(0.0, f64::max); }
        if s.vida_pct > 0 { base += rate * (self.f(i).hp_max as f64 * s.vida_pct as f64 / 100.0).min(left * self.press(i)); }
        // Los rasgos que se activan con cada habilidad regular.
        let bard = &self.mem(i).rasgos.cura_habilidad;
        if s.hueco == "regular" && !bard.is_empty() { let x = self.mean(i, bard); base += rate * team.iter().map(|t| self.aid(i, *t, x, left)).sum::<f64>(); }
        base -= s.coste_pct / 100.0 * self.f(i).hp_max as f64 * 0.6;
        let hits = s.golpes > 0;
        if !hits && s.empuja > 0 { return self.seen(i).into_iter().filter(|t| self.dist(i, *t) <= 1 && (self.trato(i).distancia == "lejos" || self.f(i).hp * 2 < self.f(i).hp_max)).min_by_key(|t| self.dist(i, *t)).map(|t| Plan { what: Do::Skill(k), to: vec![t], walk: 0, value: 1.0 }); }
        if !hits && s.enemigos.is_empty() { return (base > 0.0).then_some(Plan { what: Do::Skill(k), to: prey.into_iter().collect(), walk: 0, value: base }); }
        let (stat, extra, kind) = self.swing(i, s);
        let n = s.objetivos.max(1) as usize;
        for w in if s.hueco == "menor" { vec![0] } else { self.walks(i) } {
            let mut each: Vec<(usize, f64)> = if hits { self.targets(i, &stat, s.alcance, n > 1, w) } else { self.seen(i) }.into_iter().filter(|t| self.beats(i, *t, &s.mayor)).map(|t| {
                let mut v = 0.0;
                let mut p = 1.0;
                if hits {
                    let extra = self.bloody(t, s, &extra);
                    let mut e = self.est_as(i, t, &stat, &extra, s.sin_bonos, s.sin_defensa || self.sneaks(i, t) && !s.se_defiende, &kind, true);
                    // Desde el sigilo solo el primer golpe salta la defensa, salvo que la habilidad entera salga de él.
                    if s.golpes > 1 && !s.acecha && !s.sin_defensa && !s.se_defiende && self.sneaks(i, t) { let y = self.est_as(i, t, &stat, &extra, s.sin_bonos, false, &kind, true); let k = s.golpes as f64; e = Est { e: (e.e + y.e * (k - 1.0)) / k, hit: (e.hit + y.hit * (k - 1.0)) / k, kill: e.kill.max(y.kill) }; }
                    let pct = if s.pct > 0 { s.pct as f64 / 100.0 } else { 1.0 };
                    // Los golpes se suman, pero no más allá de la vida que queda.
                    let k = if n > 1 { 1.0 } else { s.golpes as f64 };
                    let sum = (e.e * k * pct).min(self.f(t).hp as f64);
                    v += sum + (1.0 - (1.0 - e.kill).powf(k)).max(if e.e * k >= self.f(t).hp as f64 { 0.5 } else { 0.0 }) * self.threat[t] * 1.5;
                    if s.roba_pct > 0 { let miss = if s.roba_grupo { team.iter().map(|x| (self.f(*x).hp_max - self.f(*x).hp) as f64).fold(0.0, f64::max) } else { (self.f(i).hp_max - self.f(i).hp) as f64 }; v += (sum * s.roba_pct as f64 / 100.0).min(miss); }
                    v *= self.taste(i, t);
                    if !s.si_critico.is_empty() { v += self.mean(i, &s.si_critico) * 0.25 * e.hit * (k - 1.0); }
                    if s.sangra_mas > 0 && self.f(t).effects.iter().any(|e| is_a(e, "sangrado")) { v += e.hit * s.sangra_mas as f64 * self.f(t).hp_max as f64 * 0.05; }
                    if !s.por_impacto.is_empty() { v += e.hit * self.mean(i, &s.por_impacto) * 0.7; }
                    v += self.stroll(i, t, w, s.alcance.unwrap_or_else(|| self.reach(i, &stat)));
                    p = if s.solo_critico { 0.25 * e.hit } else if s.todos { e.hit.powf(k) } else { 1.0 - (1.0 - e.hit).powf(k) };
                } else if !s.tira.is_empty() {
                    let (a, b) = (die_mv(self.f(i), &s.tira), die_mv(self.f(t), if s.contra.is_empty() { "Constitución" } else { &s.contra }));
                    p = above(a.0 - b.0, a.1 + b.1).0;
                }
                let st: f64 = s.al_impactar.iter().chain(&s.enemigos).map(|e| self.state_value(i, t, e, left)).sum();
                (t, v + p * st)
            }).collect();
            each.sort_by(|a, b| b.1.total_cmp(&a.1));
            // Mientras carga no gasta la marca con un golpe repartido.
            if let (true, true, Some((p, ..))) = (hits, n > 1, slow) { if each.iter().any(|x| x.0 == p) { if n > 8 { continue; } each.retain(|x| x.0 != p); } }
            each.truncate(if hits { n } else { s.alcanza.max(1) as usize });
            if each.is_empty() { continue; }
            let mut v = each.iter().map(|x| x.1).sum::<f64>() + base;
            if s.prepara > 0 { v /= (s.prepara + 1) as f64; if s.en_el_aire { v += self.total(&self.foes(i)) / team.len() as f64 * s.prepara as f64; } }
            if v > 0.0 && best.as_ref().is_none_or(|b| v > b.value) { best = Some(Plan { what: Do::Skill(k), to: each.iter().map(|x| x.0).collect(), walk: w, value: v }); }
        }
        best
    }
    /// Ataques normales y de sacrificio a su alcance. `only`: el tipo que ha salido en el 1d2.
    fn strikes(&self, i: usize, only: Option<&str>) -> Vec<Plan> {
        let m = self.mem(i);
        let mut out = vec![];
        let mut gamble = self.gambles(i);
        if self.f(i).cds.contains_key("sacrificio") && !self.reckless(i) && self.cd(i, "sacrificio", 3) > 0 { gamble = 0; }
        // Sin otra habilidad fuerte que guardar, lo que se guarda es el sacrificio.
        if gamble == 1 && self.patient(i).is_some_and(|(p, n, top)| top - n == 1 && self.saved(i, p).is_none()) { gamble = 0; }
        let twice = |s: &str| if m.rasgos.doble == s { 2.0 } else { 1.0 };
        let heal = if m.rasgos.cura_golpe.is_empty() { 0.0 } else { let x = self.mean(i, &m.rasgos.cura_golpe); self.rate(i) * self.allies(i).iter().map(|t| self.aid(i, *t, x, 2.0)).fold(0.0, f64::max) };
        // Si salen todos los dados a 1 se pierde el turno siguiente: con dados pequeños pasa a menudo.
        let slip = |s: &str| if s == "Arcano" { 0.0 } else { self.threat[i] / (self.f(i).faces(s) as f64).powi(self.f(i).dice_n(s) as i32) };
        for (k, s) in m.ataques.iter().enumerate().filter(|(_, s)| only.is_none_or(|o| o == s.stat)) {
            for w in self.walks(i) { for t in self.targets(i, &s.stat, None, false, w) {
                let e = self.est(i, t, &s.stat, &s.extra, false, false, &s.kind, true);
                let v = self.worth(t, Est { e: (e.e * twice(&s.stat)).min(self.f(t).hp as f64), ..e }) * if s.kind == "Normal" || s.kind.is_empty() { 1.0 } else { 1.08 } * self.taste(i, t) + self.stroll(i, t, w, self.reach(i, &s.stat)) + e.hit * heal - slip(&s.stat);
                out.push(Plan { what: Do::Hit(k), to: vec![t], walk: w, value: v });
                if gamble > 0 && !self.sneaks(i, t) {
                    let x = self.est(i, t, &s.stat, &join(&s.extra, &m.rasgos.sacrificio_extra), false, true, &s.kind, true);
                    // A cambio, el próximo golpe que reciba salta su defensa.
                    let risk = self.foes(i).iter().filter(|j| **j != t || x.kill < 0.6).map(|j| { let (st, ex, ki) = self.best_strike(*j); self.est(*j, i, &st, &ex, false, true, &ki, true).e - self.est(*j, i, &st, &ex, false, false, &ki, true).e }).fold(0.0, f64::max);
                    out.push(Plan { what: Do::Sacrifice(k), to: vec![t], walk: w, value: self.worth(t, x) * self.taste(i, t) - risk * self.care(i) + self.stroll(i, t, w, self.reach(i, &s.stat)) + x.hit * heal - slip(&s.stat) + if gamble > 1 { 1000.0 } else { 0.0 } });
                }
            } }
        }
        // Pega con su mejor estadística. Otra solo cuenta si esa no llega a nadie o si de verdad rinde más.
        if !m.auto && m.ataques.len() > 1 {
            let main = self.best_strike(i).0;
            let stat = |p: &Plan| match p.what { Do::Hit(k) | Do::Sacrifice(k) => m.ataques[k].stat == main, _ => true };
            let top = out.iter().filter(|p| stat(p)).map(|p| p.value).fold(f64::NEG_INFINITY, f64::max);
            let floor = if top > f64::NEG_INFINITY { top.max(0.0) * 1.15 + 0.5 } else { self.threat[i] * 0.1 };
            out.retain(|p| stat(p) || p.value > floor);
        }
        out
    }

    fn walk(&mut self, i: usize, w: i64) -> Res<()> { if w != 0 { self.c.fighters[i].used_minor = true; let m = if w < 0 { self.stride(i) } else { 1 }; self.go(i, w < 0, m, false)?; } Ok(()) }
    fn put(&mut self, i: usize, t: usize, e: &Effect) {
        let mut e = e.clone();
        if e.obliga == "yo" { e.obliga = self.f(i).id.clone(); }
        if e.contra == "él" { e.contra = self.f(t).id.clone(); }
        if e.contra == "yo" { e.contra = self.f(i).id.clone(); }
        // Lo que limita acciones atraviesa la sobrearmadura; el resto no.
        let bad = self.f(i).side != self.f(t).side;
        if bad && !self.mem(t).rasgos.inmune.is_empty() && harmful(&e) && (self.mem(t).rasgos.inmune.iter().any(|x| x == "todo") || (e.nombre == "Envenenado")) { return; }
        if bad && self.mem(t).rasgos.inmune.iter().any(|x| x == "Constitución") && (e.stat.as_deref() == Some("Constitución") || e.defensa_pct > 0 || !e.menos_defensa.is_empty()) { return; }
        if bad && self.f(t).armor > 0 && !e.fuente && !(e.sin_regular || e.sin_menor || e.sin_atacar) { return; }
        if !self.f(t).active() { return; }
        if bad && !e.fuente && self.c.shrug(t) { return; }
        e = self.fit(t, &e);
        if !self.season(i, t, &mut e) { return; }
        if bad && !e.resiste.is_empty() {
            let s = e.resiste.split('/').max_by_key(|s| self.f(t).stat(s)).unwrap_or("Fuerza").to_string();
            e.resiste.clear();
            if self.test(t, &s, 10) { let m = format!("{} evita «{}» con {s}.", self.f(t).name, e.nombre); self.c.say(m); return; }
        }
        if bad && harmful(&e) && self.mem(t).rasgos.espejo && !self.memo(t).mirrored {
            self.note(t).mirrored = true;
            let m = format!("{} devuelve «{}».", self.f(t).name, e.nombre); self.c.say(m);
            let back = Effect { obliga: String::new(), contra: String::new(), de: String::new(), ..e };
            if self.f(i).active() { self.put(t, i, &back); }
            return;
        }
        if bad && e.sin_atacar { e.magico |= matches!(self.best_strike(i).0.as_str(), "Arcano" | "Carisma"); }
        e.de = self.f(i).id.clone();
        // Los estados bajan al acabar el turno de quien los lleva: lo puesto en el propio turno no lo gasta.
        let name = self.f(t).name.clone();
        if !bad && t == self.c.turn && e.usos == 0 && e.turnos < 900 { e.turnos += 1; }
        let f = &mut self.c.fighters[t];
        f.effects.retain(|x| x.nombre != e.nombre);
        let hurt = bad && harmful(&e);
        if e.turnos < 900 { let n = e.nombre.clone(); f.effects.push(e); self.c.say(format!("{name}: {n}.")); } else { f.effects.push(e); }
        if hurt { self.fire(t, Ev::Estado, Some(i)); }
    }
    fn heal(&mut self, i: usize, t: usize, x: i64) {
        if x <= 0 { return; }
        let aura: Vec<String> = self.f(t).effects.iter().filter(|e| !e.cura_mas.is_empty()).map(|e| e.cura_mas.clone()).collect();
        let mut x = x + aura.iter().map(|e| self.throw(i, e)).sum::<i64>();
        let tr = self.mem(i).rasgos.clone();
        if !tr.cura_extra.is_empty() { x += self.throw(i, &tr.cura_extra); }
        if !tr.cura_primera.is_empty() && !self.memo(i).cured { self.note(i).cured = true; x += self.throw(i, &tr.cura_primera); }
        if tr.cura_baja > 0 && self.f(t).hp * 2 < self.f(t).hp_max { x = round_half(x, 100 + tr.cura_baja); }
        let before = self.f(t).hp;
        self.c.heal(t, x, true, self.r);
        let w = self.who(i);
        self.out[w].healed += (self.f(t).hp - before).max(0);
        self.mood(t);
        if t != i && self.f(t).hp > before { self.fire(i, Ev::Curo, Some(t)); self.fire(t, Ev::MeCuran, Some(i)); }
        if self.f(t).hp > before { for x in self.allies(t) { if x != t && self.dist(x, t) <= 2 { self.fire(x, Ev::CuranAliado, Some(t)); } } }
        if !tr.escudo_cura.is_empty() && t != i && self.f(t).active() && self.f(t).armor == 0 { let a = self.throw(i, &tr.escudo_cura); self.shield(t, a); }
        if !tr.cura_propia.is_empty() && t != i && self.f(i).active() && !self.live[w].sap {
            self.live[w].sap = true;
            let (y, had) = (self.throw(i, &tr.cura_propia), self.f(i).hp);
            self.c.heal(i, y, true, self.r);
            self.out[w].healed += self.f(i).hp - had;
        }
    }
    /// La sobrearmadura no se suma: queda la mayor.
    fn shield(&mut self, t: usize, x: i64) {
        let f = &mut self.c.fighters[t];
        if x <= f.armor || f.cds.contains_key("sobrearmadura") { return; }
        f.armor = x;
        let m = format!("{} recibe {x} de sobrearmadura.", f.name); self.c.say(m);
    }
    /// El daño a un enemigo marcado cura a los aliados cercanos de quien lo marcó: primero al que está peor.
    fn spring(&mut self, t: usize, dealt: i64) {
        let Some(id) = self.f(t).effects.iter().find(|e| e.fuente).map(|e| e.de.clone()) else { return };
        let Some(c) = self.c.fighters.iter().position(|f| f.id == id) else { return };
        let mut l: Vec<usize> = (0..self.c.fighters.len()).filter(|x| self.f(*x).side == self.f(c).side && self.f(*x).active() && self.dist(*x, t) <= 2).collect();
        l.sort_by_key(|x| self.f(*x).hp * 100 / self.f(*x).hp_max);
        let mut rest = dealt;
        for x in l { let y = rest.min(self.f(x).hp_max - self.f(x).hp); if y > 0 { self.heal(c, x, y); rest -= y; } }
    }

    /// Un golpe con todo lo que ocurre alrededor: quién lo recibe, cómo reacciona y qué provoca.
    #[allow(clippy::too_many_arguments)]
    fn hit(&mut self, i: usize, mut t: usize, stat: &str, extra: &str, kind: &str, mut a: Attack, back: bool) -> Res<i64> {
        if !self.f(i).active() || !self.f(t).active() || self.f(i).side != self.f(t).side && self.hidden(t) { return Ok(0); }
        let hid = !back && self.hidden(i);
        let sneak = hid && a.mode != "defendido" && self.sneaks(i, t);
        if sneak { a.mode = "sigilo"; }
        let open = sneak || a.mode == "sacrificio";
        let kind = self.f(i).effects.iter().rev().find(|e| !e.tipo.is_empty() && (e.con.is_empty() || e.con == stat)).map_or(kind.to_string(), |e| e.tipo.clone());
        let (odd, p) = self.mem(i).rasgos.tipo_azar.clone();
        let kind = if p > 0 && self.c.rng.die(100) <= p { odd } else { kind };
        let kind = if kind == "Sagrado" && !self.f(t).anomalous { "Normal".to_string() } else { kind };
        let kind = if hid && !self.mem(i).rasgos.sigilo.tipo.is_empty() { self.mem(i).rasgos.sigilo.tipo.clone() } else { kind };
        let extra0 = extra.to_string();
        let extra = join(extra, &self.moment(i, t, stat));
        let ready = |b: &Self, x: usize, what: &str| if b.f(x).used_defense || b.f(x).lose_turn { None } else { b.mem(x).habilidades.iter().enumerate().find(|(k, s)| s.hueco == "defensiva" && s.defensa == what && b.can(x, *k) && b.beats(x, i, &s.mayor)).map(|(k, _)| k) };
        let mut open = open;
        if !back && !open && a.mode.is_empty() && self.dist(i, t) == 0 && self.f(t).effects.iter().any(|e| e.sin_atacar || e.sin_regular) && self.trick(i, "abrelatas") && self.test(i, "Inteligencia", 15) { a.mode = "sigilo"; open = true; }
        let mut e = self.est(i, t, stat, &extra, a.plain, open, &kind, false);
        if !a.area && !back {
            // El guerrero en guardia recibe todos los golpes contra los suyos.
            if !self.f(t).effects.iter().any(|e| e.guarda) { if let Some(x) = self.in_view(t).into_iter().find(|x| *x != t && *x != i && self.f(*x).effects.iter().any(|e| e.guarda)) {
                let (n, m) = (self.f(x).name.clone(), self.f(t).name.clone()); self.c.say(format!("{n} intercepta el golpe contra {m}.")); t = x; e = self.est(i, t, stat, &extra, a.plain, open, &kind, false);
            } }
            if self.traits(t).aroma && self.dist(i, t) < 4 { let l: Vec<usize> = self.in_view(t).into_iter().filter(|x| *x != t && *x != i).collect(); if !l.is_empty() && self.c.rng.die(4) == 4 {
                let x = l[self.c.rng.die(l.len() as i64) as usize - 1]; let (n, m) = (self.f(t).name.clone(), self.f(x).name.clone()); self.c.say(format!("El aroma de {n} confunde a su rival: el golpe va a {m}.")); t = x; e = self.est(i, t, stat, &extra, a.plain, open, &kind, false);
            } }
            // Un aliado con una habilidad para cubrir recibe el golpe si así se pierde menos.
            if let Some((x, k)) = self.in_view(t).into_iter().filter(|x| *x != t && *x != i).find_map(|x| ready(self, x, "cubre").map(|k| (x, k))) {
                let y = self.est(i, x, stat, &extra, a.plain, open, &kind, false);
                if (y.e < e.e * 0.8 || e.kill > 0.4) && y.kill < 0.2 { self.spend(x, k); let (n, m) = (self.f(x).name.clone(), self.f(t).name.clone()); self.c.fighters[x].used_defense = true; self.c.say(format!("{n} se interpone por {m}.")); t = x; e = y; }
            }
            // Proteger a quien se tiene al lado, o recibir sin defensa el golpe que lo mataría.
            if let Some((x, how)) = self.guardian(i, t, &e, |b, x, open| b.est(i, x, stat, &extra, a.plain, open, &kind, false), open) {
                self.c.fighters[x].used_defense = true;
                let (n, m) = (self.f(x).name.clone(), self.f(t).name.clone()); let w = self.who(x);
                if how { self.wait(x, "proteger", 3); *self.out[w].used.entry("Proteger".into()).or_default() += 1; if self.test(x, "Constitución", 11) { self.c.say(format!("{n} protege a {m}.")); t = x; self.c.fighters[x].used_defense = false; e = self.est(i, t, stat, &extra, a.plain, open, &kind, false); a.reaction = "defiende"; } else { self.c.say(format!("{n} intenta proteger a {m} y no llega.")); } }
                else { self.wait(x, "supremo", 3); *self.out[w].used.entry("Sacrificio Supremo".into()).or_default() += 1; self.c.say(format!("{n} se sacrifica por {m}.")); t = x; open = true; a.mode = "sacrificio"; e = self.est(i, t, stat, &extra, a.plain, true, &kind, false); }
            }
            // El cantor desvía el golpe a otro del bando, que recibe la mitad.
            if e.e >= self.f(t).hp as f64 * 0.2 { if let Some((x, k)) = self.in_view(t).into_iter().filter(|x| *x != i).find_map(|x| ready(self, x, "desvia").filter(|k| x == t || !self.mem(x).habilidades[*k].solo).map(|k| (x, k))) {
                let to = if x != t { Some(x) } else { self.in_view(t).into_iter().filter(|y| *y != t).max_by_key(|y| self.f(*y).hp + self.f(*y).armor) };
                if let Some(y) = to.filter(|y| { let z = self.est(i, *y, stat, &extra, a.plain, open, &kind, false).e / 2.0; z < e.e * 0.8 && z < self.f(*y).hp as f64 * 0.7 }) {
                    self.spend(x, k); self.c.fighters[x].used_defense = true;
                    let (n, m, o) = (self.f(x).name.clone(), self.f(t).name.clone(), self.f(y).name.clone());
                    self.c.say(format!("{n} desvía hacia {o} el golpe contra {m}, a la mitad."));
                    a.pct = Some(a.pct.unwrap_or(100) / 2); t = y; e = self.est(i, t, stat, &extra, a.plain, open, &kind, false);
                }
            } }
            // Un impacto a distancia puede quedar en nada.
            if (stat == "Destreza" || self.dist(i, t) >= 2) && e.e >= self.f(t).hp as f64 * 0.12 { if let Some((x, k)) = self.allies(t).into_iter().find_map(|x| ready(self, x, "anula").map(|k| (x, k))) {
                self.spend(x, k); self.c.fighters[x].used_defense = true;
                let (n, m, h) = (self.f(x).name.clone(), self.f(t).name.clone(), self.mem(x).habilidades[k].name.clone());
                self.c.say(format!("{n} protege a {m} con {h}: el impacto no le hace nada."));
                return Ok(0);
            } }
            if self.f(t).effects.iter().any(|x| x.evita) { let n = self.f(t).name.clone(); self.c.fighters[t].effects.retain(|x| !x.evita); self.c.say(format!("{n} evita el ataque de {}.", self.f(i).name)); return Ok(0); }
            // Cambiar de sitio con otro para que reciba el golpe en su lugar.
            if e.e >= self.f(t).hp as f64 * 0.12 { if let Some(k) = ready(self, t, "sabotea") {
                let to = self.seen(t).into_iter().filter(|x| *x != i).max_by(|a, b| self.threat[*a].total_cmp(&self.threat[*b]));
                if let Some(x) = to {
                    self.spend(t, k); self.c.fighters[t].used_defense = true;
                    let mine = self.throw(t, &self.mem(t).habilidades[k].tira.clone()); let theirs = self.throw(i, &join(&format!("1d{stat}"), &extra));
                    let (n, o) = (self.f(t).name.clone(), self.f(x).name.clone());
                    if mine > theirs { self.c.say(format!("{n} cambia de sitio con {o}, que recibe el golpe.")); let (p, q) = (self.f(t).pos, self.f(x).pos); self.c.fighters[t].pos = q; self.c.fighters[x].pos = p; return self.hit(i, x, stat, &extra0, &kind, Attack { reaction: "defiende", ..a }, true); }
                    self.c.say(format!("{n} intenta cambiar de sitio con {o} y no puede ({mine} contra {theirs})."));
                    a.reaction = "defiende";
                }
            } }
        }
        let severe = e.e >= self.f(t).hp as f64 * 0.12 || self.mem(t).auto && e.e > 0.5;
        let dodge = if severe && !back && !a.area { ready(self, t, "evita") } else { None };
        if let Some(k) = dodge {
            self.spend(t, k); self.c.fighters[t].used_defense = true;
            let s = self.mem(t).habilidades[k].clone();
            let n = self.f(t).name.clone();
            // Algunas defensas dependen de superar la tirada del agresor.
            if !s.tira.is_empty() { let mine = self.throw(t, &join(&format!("1d{}", s.tira), &s.extra)); let theirs = self.est(i, t, stat, &extra, a.plain, true, &kind, false).e as i64; if mine <= theirs { self.c.say(format!("{n} intenta {} y falla.", s.name)); return self.hit(i, t, stat, &extra0, &kind, Attack { reaction: "defiende", ..a }, false); } }
            self.c.say(format!("{n} evita el ataque de {} con {}.", self.f(i).name, s.name));
            if s.golpes > 0 { self.swing_all(t, &s, &[i], true)?; }
            return Ok(0);
        }
        let mut mirror = if severe && !back && !a.area { ready(self, t, "refleja") } else { None };
        // Aguantar el golpe entero para devolverlo con el del bando.
        let soak = if severe && !back && !open && e.e < self.f(t).hp as f64 * 0.35 { ready(self, t, "amplifica") } else { None };
        if let Some(k) = soak { let s = self.mem(t).habilidades[k].name.clone(); let n = self.f(t).name.clone(); self.spend(t, k); self.c.fighters[t].used_defense = true; self.c.say(format!("{n} usa {s}: recibe el golpe entero para devolverlo.")); a.mode = "sacrificio"; open = true; }
        // Cargas que se gastan al defender.
        if e.e >= self.f(t).hp as f64 * 0.03 && !back && !open && !a.area && self.memo(t).charges == 0 && self.f(t).hp * 5 > self.f(t).hp_max * 2 { if let Some(k) = ready(self, t, "castigo") {
            self.spend(t, k); let w = self.who(t); self.live[w].ready.insert(k, 9000); self.note(t).charges = 3;
            let x = (self.f(t).hp_max as f64 * self.mem(t).habilidades[k].coste_pct / 100.0).round() as i64; self.c.fighters[t].hp = (self.f(t).hp - x).max(1);
            let m = format!("{} paga {x} de vida por tres cargas de castigo.", self.f(t).name); self.c.say(m);
        } }
        // Recién salido del sigilo, puede fiarlo todo a su cabeza.
        if !back && !open && !a.area && self.memo(t).bare && self.knows(t, "a plena vista") {
            let (int, con) = (self.mean(t, "1dInteligencia"), self.mean(t, "1dConstitución")); let p = self.chance(t, "Inteligencia", 15);
            if p * (int - con) > (1.0 - p) * con && self.trick(t, "a plena vista") { if self.test(t, "Inteligencia", 15) { a.defend = Some("Inteligencia"); } else { a.mode = "sacrificio"; open = true; } }
        }
        let will = self.dodges(t);
        let mut reaction = "";
        let f = self.f(t);
        if will > 0 && soak.is_none() && self.memo(t).charges == 0 && mirror.is_none() && !hid && !a.area && a.reaction != "ninguna" && a.reaction != "defiende" && !f.used_defense && !f.lose_turn && !f.cds.contains_key("esquivar") {
            // Esquivar compensa si deja menos daño que defender.
            let raw = self.est(i, t, stat, &extra, a.plain, true, &kind, false).e;
            let md = f.stat("Destreza") / int(self.r, "/desafio/puntos_por_modificador", 10).max(1);
            let bands = self.r["combate"]["esquive"].as_array();
            let md = md + self.traits(t).esquiva_mas + self.mean(t, &self.traits(t).esquiva_bono) as i64;
            let pct = (1..=20).map(|n| { let v = if n == 1 { 1 } else { (n + md).max(2) }; let p = bands.and_then(|x| x.iter().find(|b| v <= int(b, "/hasta", 99))).map_or(100, |b| int(b, "/dano_pct", 100)); if open && p > 0 && p < 100 { 100 } else { p } }).sum::<i64>() as f64 / 2000.0;
            if will > 1 || raw * pct < e.e * 0.9 && e.e > 1.0 { reaction = "esquivar"; }
        }
        let mut guard = self.guard(i, t, stat);
        let punish = reaction.is_empty() && !open && !back && self.memo(t).charges > 0;
        if punish { let x = self.f(t).faces("Destreza"); guard = join(&guard, &format!("1d{x}")); self.note(t).charges -= 1; if self.memo(t).charges == 0 { let w = self.who(t); if let Some(k) = self.mem(t).habilidades.iter().position(|s| s.defensa == "castigo") { let cd = self.mem(t).habilidades[k].cd; self.live[w].ready.insert(k, cd + 1); } } }
        let tt = self.traits(t);
        if reaction.is_empty() && !open && !tt.salva.is_empty() && self.memo(t).saved == 0 && (e.kill > 0.25 || severe && self.f(t).hp * 2 < self.f(t).hp_max) { self.note(t).saved = 1; guard = join(&guard, &tt.salva); }
        if a.defend.is_none() { let s = self.shield_stat(t); a.defend = STATS.into_iter().find(|x| *x == s); }
        if reaction == "esquivar" { a.dodge = tt.esquiva_mas + self.throw(t, &tt.esquiva_bono); a.dodge_mode = tt.esquiva_ventaja; }
        let ti = self.traits(i);
        a.least = ti.minimo.max(self.plus(i, t, En::Suelo, stat)); a.least_def = tt.minimo_defensa.max(self.plus(t, i, En::SueloDefensa, stat));
        a.again = ti.repite_pifia > self.memo(i).rerolls; a.again_def = tt.repite_defensa > 0 && self.memo(t).fired.get(&usize::MAX).is_none_or(|x| x.0 < tt.repite_defensa);
        a.no_crit |= tt.frena_critico > self.memo(t).fired.get(&(usize::MAX - 1)).map_or(0, |x| x.0);
        if a.mode == "sacrificio" && tt.medio_sacrificio && !back { a.pct = Some(a.pct.unwrap_or(100) / 2); }
        // Factor Sorpresa: el primer golpe entre los dos no descubre a quien va por delante.
        let shock = hid && !a.area && !self.live[self.who(i)].quiet && !self.memo(i).seen.contains(&self.who(t)) && !self.memo(t).seen.contains(&self.who(i)) && self.f(i).initiative > self.f(t).initiative && self.trick(i, "factor sorpresa");
        let bare = self.f(i).effects.iter().any(|e| e.desarma);
        let extra = if bare { self.moment(i, t, stat) } else { extra };
        let flat = self.plus(t, i, En::Reduce, stat);
        if flat != 0 { self.c.fighters[t].effects.push(Effect { nombre: "·".into(), turnos: 1, reduce: flat, ..Default::default() }); }
        if !guard.is_empty() { self.c.fighters[t].effects.push(Effect { nombre: "·".into(), turnos: 1, defensa: guard, ..Default::default() }); }
        // Quien ve el hueco salta escudos y reducciones; quien acechaba golpea con más facilidad en crítico.
        let eye = self.mem(i).rasgos.ciclope && self.f(i).stat("Fuerza") > self.f(t).stat("Constitución");
        let kept = self.f(t).armor;
        if eye { self.c.fighters[t].armor = 0; }
        let prey = self.live[self.who(i)].prey.filter(|p| self.mem(i).rasgos.acecho.1 > 0 && p.0 == self.who(t)).map_or(0, |p| p.1.max(0));
        let sharp = self.plus(i, t, En::Critico, stat);
        if prey > 0 {
            let (n, o) = (self.f(i).name.clone(), self.f(t).name.clone());
            self.c.say(format!("{n} descarga su marca sobre {o}: {prey} {}.", if prey == 1 { "carga" } else { "cargas" }));
            if prey >= self.mem(i).rasgos.acecho.1 { let w = self.who(i); *self.out[w].used.entry("Golpe con todas las cargas".into()).or_default() += 1; }
        }
        if eye || prey > 0 || sharp > 0 {
            let base = self.f(i).effects.iter().filter(|e| e.critico_pct > 0 && (e.con.is_empty() || e.con == stat)).map(|e| e.critico_pct).min().unwrap_or(75);
            self.c.fighters[i].effects.push(Effect { nombre: "·".into(), turnos: 1, ignora_reduccion: eye, critico_pct: if prey > 0 || sharp > 0 { base - 5 * prey - sharp } else { 0 }, ..Default::default() });
        }
        let had: Vec<String> = self.f(t).effects.iter().map(|e| e.nombre.clone()).collect();
        let (hp, arm) = (self.f(t).hp, self.f(t).armor);
        // Lo que prometió para su próximo golpe.
        let gift: Vec<Effect> = self.f(i).effects.iter().filter(|e| e.con.is_empty() || e.con == stat).flat_map(|e| e.aplica.clone()).collect();
        let from = self.c.log.len();
        let t_who = self.who(t);
        let mut d = self.c.attack(i, t, &Attack { stat, kind: &kind, extra: &extra, reaction, weak_stat: Some(stat_of(self.f(t))), force: true, ..a }, self.r)?;
        for x in [i, t] { self.c.fighters[x].effects.retain(|e| e.nombre != "·"); }
        if eye { self.c.fighters[t].armor = kept; }
        let (me, wm) = (self.f(i).id.clone(), self.who(i));
        let last = self.c.last;
        if last.reroll { self.note(i).rerolls += 1; }
        if last.reroll_def { self.note(t).fired.entry(usize::MAX).or_default().0 += 1; }
        if last.held { self.note(t).fired.entry(usize::MAX - 1).or_default().0 += 1; let m = format!("{} frena un golpe crítico.", self.f(t).name); self.c.say(m); }
        // Los estados del tipo de daño también cambian según quién los pone y quién los recibe.
        let physical = !matches!(stat, "Arcano" | "Carisma") && !matches!(kind.as_str(), "Tóxico" | "Psíquico" | "Corrupto" | "Debilitante");
        let fresh: Vec<Effect> = self.f(t).effects.iter().filter(|e| e.de.is_empty() && !had.contains(&e.nombre)).cloned().collect();
        for mut e in fresh {
            let n = e.nombre.clone(); let keep = self.season(i, t, &mut e); e.magico = !physical;
            let l = &mut self.c.fighters[t].effects;
            if keep { if let Some(x) = l.iter_mut().find(|x| x.nombre == n) { *x = Effect { de: me.clone(), ..e }; } } else { l.retain(|x| x.nombre != n); let m = format!("{} no nota el estado «{n}».", self.f(t).name); self.c.say(m); }
        }
        *self.out[wm].with.entry(stat.into()).or_default() += 1;
        self.live[wm].struck = true;
        self.live[wm].mark = Some(t_who);
        self.used_up(i, t, En::Ataque, stat);
        if reaction.is_empty() && !open { self.used_up(t, i, En::Defensa, stat); self.note(t).defended = true; }
        self.used_up(t, i, En::Reduce, stat);
        { let m = self.note(i); m.attacked = true; if !m.seen.contains(&t_who) { m.seen.push(t_who); } if m.aimed == Some(t_who) { m.row += 1 } else { m.aimed = Some(t_who); m.row = 1; } if d > 0 { m.dodged = 0; m.missed = None } else { m.dodged += 1; m.missed = Some(t_who) } }
        { let m = self.note(t); if m.by == Some(wm) { m.by_row += 1 } else { m.by = Some(wm); m.by_row = 1; } }
        { let o = &mut self.out[wm]; o.tries += 1; o.lands += usize::from(d > 0); o.crits += usize::from(last.crit); o.top = o.top.max(d); }
        if reaction == "esquivar" && d == 0 { self.out[t_who].dodges += 1; }
        if hid { *self.out[wm].used.entry("Ataque desde sigilo".into()).or_default() += 1; if shock { let m = format!("{} golpea sin dejarse ver.", self.f(i).name); self.c.say(m); self.note(i).calm = true; } else if !a.area && !self.live[wm].hold && !(ti.sigue_oculto > 0 && last.nat >= ti.sigue_oculto) { self.expose(i); } }
        if let Some(p) = &mut self.live[wm].prey { if p.0 == t_who { p.1 = -1; } }
        self.live_mut(t).pain = false;
        if reaction == "" && !open { if let Some(x) = self.mem(t).rasgos.ante.get(&kind).copied().filter(|_| d > 0) {
            // Cuerpos que resisten o sufren más un tipo de daño.
            if x > 0 { self.c.damage(t, x, self.r); d += x; } else if arm == 0 && self.f(t).hp > 0 { let x = (-x).min(d); self.c.fighters[t].hp += x; d -= x; }
        } }
        if d > 0 { if let Some(p) = self.traits(t).ante_pct.get(&kind).copied() {
            let x = round_half(d, p.abs()); if p > 0 { self.c.damage(t, x, self.r); d += x; } else if arm == 0 && self.f(t).hp > 0 { self.c.fighters[t].hp += x; d -= x; }
        } }
        let crit = self.c.log[from..].iter().any(|l| l.contains(". Crítico"));
        let (wi, wt) = (self.who(i), self.who(t));
        let real = if arm > 0 { (arm - self.f(t).armor).max(0) } else { (hp - self.f(t).hp).max(0) };
        self.out[wi].dealt += real; self.out[wt].taken += real; self.note(t).hurt += real;
        if real > 0 { let n = if back || self.cause.is_empty() { "Respuestas".to_string() } else { self.cause.clone() }; *self.out[wi].by.entry(n).or_default() += real; self.spring(t, real); }
        if soak.is_some() && d > 0 && self.f(t).active() { for x in self.allies(t) { if self.dist(x, t) <= 2 { self.put(t, x, &Effect { nombre: "Amplificado".into(), turnos: 1, ataque: d.to_string(), usos: 1, ..Default::default() }); } } }
        if punish && d == 0 || self.traits(t).devuelve && reaction == "esquivar" && last.dodge == 20 && self.dist(i, t) >= 2 { mirror = Some(usize::MAX); }
        if let Some(k) = mirror { if k != usize::MAX { self.spend(t, k); self.c.fighters[t].used_defense = true; } if d == 0 && self.f(t).active() && self.f(i).active() { let n = self.f(t).name.clone(); self.c.say(format!("{n} devuelve el ataque.")); let x = self.c.fighters[t].clone(); let copy = self.f(i).clone();
            // Se defiende de su propio ataque: se tira con los dados del agresor.
            let y = &mut self.c.fighters[t]; y.stats.insert(stat.into(), copy.faces(stat)); y.count.insert(stat.into(), copy.dice_n(stat)); y.bonus.insert(stat.into(), copy.fixed(stat));
            self.hit(t, i, stat, "", &kind, Attack::default(), true)?;
            let y = &mut self.c.fighters[t]; y.stats = x.stats; y.count = x.count; y.bonus = x.bonus; } }
        if d > 0 {
            if self.f(t).downed.is_some() { self.fall(t); }
            if self.f(t).downed.is_some() { self.out[wi].kills += 1; self.live[wi].beaten += 1; }
            let (tr, tt) = (self.mem(i).rasgos.clone(), self.mem(t).rasgos.clone());
            if !tt.dolor.is_empty() { self.live_mut(t).pain = true; }
            for e in &gift { self.put(i, t, e); }
            for (on, e) in [(crit, &tr.critico_estado), (true, &tr.impacto_estado)] { if let (true, Some(e)) = (on, e) { self.put(i, t, e); } }
            if crit && !tr.critico_dado.is_empty() && stat == "Arcano" { let x = self.throw(i, &tr.critico_dado); self.c.damage(t, x, self.r); self.out[wi].dealt += x; self.out[wt].taken += x; }
            if tr.racha_ataque.1 > 0 { let l = &mut self.live[wi].streak; l.retain(|k, _| k.1 != HIT || k.0 == wt); *l.entry((wt, HIT)).or_default() += 1; }
            if tr.racha_defensa.1 > 0 { *self.live[wi].streak.entry((wt, WARD)).or_default() += 1; }
            if !tr.cura_golpe.is_empty() && !back { if let Some(x) = self.allies(i).into_iter().filter(|x| self.f(*x).hp < self.f(*x).hp_max).min_by_key(|x| self.f(*x).hp * 100 / self.f(*x).hp_max) { let h = self.throw(i, &tr.cura_golpe); self.heal(i, x, h); } }
            if !back && self.f(t).active() {
                if tt.descarga > 0 && self.dist(i, t) <= 1 && self.c.rng.die(10) >= tt.descarga { self.put(t, i, &Effect { nombre: "Paralizado".into(), turnos: 1, sin_atacar: true, ..Default::default() }); }
                // El cuerpo ardiente responde a un crítico con un ataque de Arcano a dos objetivos.
                if crit && tt.contraataca { for x in self.seen(t).into_iter().take(2) { self.hit(t, x, "Arcano", "", "Carnífice", Attack { area: true, ..Default::default() }, true)?; } }
            }
        } else if self.mem(t).rasgos.racha_fallo.1 > 0 { *self.live[wt].streak.entry((wi, MISS)).or_default() += 1; }
        self.after_hit(i, t, d, crit, reaction, open, back, a.area)?;
        if !back && self.f(t).active() && self.f(i).active() {
            if let Some(k) = ready(self, t, "contraataca").or(if d == 0 { ready(self, t, "castiga") } else { None }) {
                self.spend(t, k); self.c.fighters[t].used_defense = true;
                let s = self.mem(t).habilidades[k].clone();
                self.c.say(format!("{} contraataca con {}.", self.f(t).name.clone(), s.name));
                self.swing_all(t, &s, &[i], true)?;
            }
        }
        Ok(d)
    }
    /// Quién puede recibir el golpe por `t`: verdadero si lo protege y se defiende, falso si se sacrifica sin defenderse.
    fn guardian(&self, i: usize, t: usize, e: &Est, est: impl Fn(&Self, usize, bool) -> Est, open: bool) -> Option<(usize, bool)> {
        let free = |x: &usize| *x != t && *x != i && !self.mem(*x).bestia && !self.f(*x).used_defense && !self.f(*x).lose_turn && self.trato(*x).protege != "nunca";
        for x in self.in_view(t).into_iter().filter(free) {
            let always = self.trato(x).protege == "siempre";
            if self.traits(x).protector && self.dist(x, t) == 0 && !self.f(x).cds.contains_key("proteger") { let y = est(self, x, open); if y.kill < 0.2 && (always || y.e < e.e * 0.85 || e.kill > 0.4) { return Some((x, true)); } }
            if !self.f(x).cds.contains_key("supremo") && (e.kill > 0.5 || always && e.e > self.f(t).hp as f64 * 0.25) { let y = est(self, x, true); if y.kill < 0.1 && y.e < self.f(x).hp as f64 * 0.5 { return Some((x, false)); } }
        }
        None
    }
    /// Lo que provoca un golpe en quienes lo dan, lo reciben o lo ven.
    #[allow(clippy::too_many_arguments)]
    fn after_hit(&mut self, i: usize, t: usize, d: i64, crit: bool, reaction: &str, open: bool, back: bool, area: bool) -> Res<()> {
        let (last, up) = (self.c.last, self.f(t).active());
        if d > 0 {
            if up { self.fire(t, if crit { Ev::ReciboCritico } else { Ev::Recibo }, Some(i)); if crit { self.fire(t, Ev::Recibo, Some(i)); } self.fire(t, Ev::VidaBaja, Some(i)); self.mood(t); }
            self.fire(i, Ev::Impacto, Some(t));
            if crit { self.fire(i, Ev::Critico, Some(t)); }
            if !up { self.fire(i, Ev::Derroto, Some(t)); }
        } else {
            self.fire(i, Ev::Fallo, Some(t));
            if last.fumble { self.fire(i, Ev::Pifia, Some(t)); self.fire(t, Ev::PifiaRival, Some(i)); }
            if reaction == "esquivar" { self.fire(t, Ev::Esquivo, Some(i)); } else if !open { self.fire(t, Ev::Aguanto, Some(i)); }
        }
        if reaction.is_empty() && !open && up { self.fire(t, Ev::Defiendo, Some(i)); if last.perfect { self.fire(t, Ev::DefiendoCritico, Some(i)); } }
        if back { return Ok(()); }
        if area && d == 0 && reaction.is_empty() && !open && up && !self.hidden(t) && !self.watched(t) && self.trick(t, "entre el polvo") && self.test(t, "Inteligencia", 10) { let roll = self.c.rng.die(20) + self.wit(t); self.hide(t, roll, 2, false); }
        if !area && self.f(i).active() { for x in self.allies(t) { if x != t && self.hidden(x) && self.dist(x, i) <= 1 && self.dist(x, t) <= 1 && self.f(i).active() && self.trick(x, "rapina letal") { self.strike_back(x, i)?; } } }
        Ok(())
    }
    fn live_mut(&mut self, i: usize) -> &mut Live { let w = self.who(i); &mut self.live[w] }
    /// Alguien llega a 0: puede que un rasgo o una habilidad lo mantenga con 1 de vida.
    fn fall(&mut self, t: usize) {
        let w = self.who(t);
        self.live[w].hid = None;
        let back = self.m[w].rasgos.corazon_pct;
        if back > 0 && !self.live[w].heart {
            self.live[w].heart = true;
            let f = &mut self.c.fighters[t]; f.downed = None; f.hp = (f.hp_max * back / 100).max(1);
            let m = format!("{} se rehace con {} de vida.", f.name, f.hp); self.c.say(m);
            return;
        }
        let keep = if self.live[w].stand.is_some() { true }
            else if self.m[w].rasgos.fenix && !self.memos[w].fenix { self.memos[w].fenix = true; true }
            else if self.m[w].rasgos.resiste > 0 && !self.live[w].stood { self.live[w].stood = true; self.live[w].stand = Some(self.m[w].rasgos.resiste); true }
            else if let Some(k) = self.m[w].habilidades.iter().enumerate().find(|(k, s)| s.defensa == "aguanta" && !self.live[w].ready.contains_key(k)).map(|(k, _)| k) { self.spend(t, k); true }
            else { false };
        if keep { let f = &mut self.c.fighters[t]; f.downed = None; f.hp = 1; let n = f.name.clone(); self.c.say(format!("{n} resiste con 1 de vida.")); return; }
        if self.memos[w].fallen { return; }
        self.memos[w].fallen = true;
        self.fire(t, Ev::Caigo, None);
        for x in self.allies(t) { self.note(x).lost += 1; self.fire(x, Ev::CaeAliado, Some(t)); }
    }
    fn spend(&mut self, i: usize, k: usize) {
        let s = &self.mem(i).habilidades[k];
        let w = self.who(i);
        let gone = *self.out[w].used.get(&s.name).unwrap_or(&0) as i64 + 1;
        let (n, cd) = (s.name.clone(), if s.una || s.usos > 0 && gone >= s.usos { i64::MAX / 2 } else { s.cd });
        // Como el resto de recargas: el turno en que se usa no cuenta.
        if cd > 0 { self.live[w].ready.insert(k, cd + 1); }
        *self.out[w].used.entry(n).or_default() += 1;
    }
    /// Todos los golpes de una habilidad, con sus estados.
    fn swing_all(&mut self, i: usize, s: &Skill, to: &[usize], back: bool) -> Res<()> {
        let (stat, extra, mut kind) = self.swing(i, s);
        if s.tipos.len() > 1 { kind = s.tipos[self.c.rng.die(s.tipos.len() as i64) as usize - 1].clone(); }
        let area = s.objetivos > 1;
        let per = if area { 1 } else { s.golpes };
        let (mut dealt, mut most) = (0, 0);
        for (x, &t) in to.iter().enumerate() {
            let pct = if x > 0 && s.segundo_pct > 0 { s.segundo_pct } else { s.pct };
            let (mut landed, mut sharp) = (0, false);
            let extra = self.bloody(t, s, &extra);
            let w = self.who(i);
            // Si la habilidad entera sale del sigilo, no se descubre hasta el último golpe.
            self.live[w].hold = s.acecha && per > 1;
            for _ in 0..per { let extra = if sharp { join(&extra, &s.si_critico) } else { extra.clone() }; let d = self.hit(i, t, &stat, &extra, &kind, Attack { area, plain: s.sin_bonos, pct: (pct > 0).then_some(pct), mode: if s.sin_defensa { "sacrificio" } else if s.se_defiende { "defendido" } else { "" }, reaction: if s.inesquivable { "defiende" } else { "" }, ..Default::default() }, back)?; sharp |= self.c.last.crit; if d > 0 { landed += 1; dealt += d; } }
            self.live[w].hold = false;
            if landed > 0 { most += 1; }
            if landed > 0 && s.sangra_mas > 0 { let mut any = false; for e in &mut self.c.fighters[t].effects { if is_a(e, "sangrado") && e.turnos < 900 { e.turnos += s.sangra_mas; any = true; } } if any { let m = format!("{} sangrará {} turnos más.", self.f(t).name, s.sangra_mas); self.c.say(m); } }
            if landed > 0 && (!s.todos || landed == per) && (!s.solo_critico || sharp) {
                for e in &s.al_impactar { self.put(i, t, e); }
                if s.empuja > 0 && self.f(t).active() { self.shove(i, t, s.empuja); }
            }
        }
        if !back { self.expose(i); }
        if most > 0 && !s.por_impacto.is_empty() && self.f(i).active() { self.put(i, i, &Effect { nombre: s.name.clone(), turnos: 2, ataque: times(most, &s.por_impacto), usos: 1, ..Default::default() }); }
        if s.roba_pct > 0 && dealt > 0 && self.f(i).active() { let t = if s.roba_grupo { self.allies(i).into_iter().min_by_key(|x| self.f(*x).hp * 100 / self.f(*x).hp_max).unwrap_or(i) } else { i }; self.heal(i, t, round_half(dealt, s.roba_pct)); }
        Ok(())
    }
    fn cast(&mut self, i: usize, k: usize, to: &[usize], free: bool) -> Res<()> {
        let s = self.mem(i).habilidades[k].clone();
        let n = self.f(i).name.clone();
        if !free {
            self.spend(i, k);
            self.c.say(format!("{n} usa {}.", s.name));
            if s.hueco == "menor" { self.c.fighters[i].used_minor = true } else { self.c.fighters[i].used_regular = true }
            if s.coste_pct > 0.0 { let x = (self.f(i).hp_max as f64 * s.coste_pct / 100.0).round() as i64; self.c.fighters[i].hp = (self.f(i).hp - x).max(1); }
            if s.prepara > 0 {
                self.live_mut(i).charge = Some((s.prepara, k));
                self.put(i, i, &Effect { nombre: if s.en_el_aire { "En el aire" } else { "Preparando" }.into(), turnos: s.prepara, intocable: s.en_el_aire, ..Default::default() });
                return Ok(());
            }
        }
        let was = std::mem::replace(&mut self.cause, s.name.clone());
        // Un consumible a la vista de un ladrón puede cambiar de manos.
        if s.consumible { if let Some(t) = self.foes(i).into_iter().find(|t| self.dist(i, *t) <= 1 && self.knows(*t, "expropiacion")) { self.trick(t, "expropiacion"); if self.test(t, "Inteligencia", 15) { let m = format!("{} le quita {} de las manos.", self.f(t).name, s.name); self.c.say(m); self.effects_of(t, &s); self.cause = was; return Ok(()); } } }
        for e in &s.propio { let mut e = e.clone(); if s.marca { if let Some(x) = to.first() { e.contra = self.f(*x).id.clone(); } } self.put(i, i, &e); }
        if s.marca { if let Some(x) = to.first() { let w = self.who(*x); self.note(i).mark = Some(w); } }
        if s.quieto { self.c.fighters[i].effects.push(Effect { nombre: "Concentrado".into(), turnos: 1 + i64::from(i == self.c.turn), sin_defensa: true, ..Default::default() }); }
        if s.prolonga > 0 { for t in self.seen(i) { if self.beats(i, t, &s.mayor) { for e in &mut self.c.fighters[t].effects { if harmful(e) && e.turnos < 900 { e.turnos += s.prolonga; } } } } }
        if s.flechas > 0 { let x = self.f(i).faces("Destreza") as usize; self.note(i).arrows = (s.flechas, 3, x); let w = self.who(i); self.live[w].ready.insert(k, 9000); }
        if s.trae { let ideal = |b: &Self, t: usize, p: i64| { let (lo, hi) = b.reach(t, &b.best_strike(t).0); b.foes(t).iter().any(|e| { let d = (b.f(*e).pos - p).abs(); d >= lo && d <= hi }) }; let p = self.f(i).pos;
            if let Some(t) = self.allies(i).into_iter().filter(|t| *t != i && self.dist(i, *t) <= 3 && !ideal(self, *t, self.f(*t).pos) && ideal(self, *t, p)).max_by(|a, b| self.threat[*a].total_cmp(&self.threat[*b])) { self.c.fighters[t].pos = p; let m = format!("{} acude junto a {n}.", self.f(t).name); self.c.say(m); self.c.fighters[t].effects.push(Effect { nombre: "En marcha".into(), turnos: 1, sin_menor: true, ..Default::default() }); } }
        if s.otra { self.live_mut(i).again = true; }
        let left = self.left(i);
        let one = if s.uno { self.chosen(i, &s, left).map(|x| x.0) } else { None };
        let team = if s.uno { one.into_iter().filter(|t| self.f(*t).active()).collect() } else if s.solo { vec![i] } else { self.allies(i) };
        for &t in &team { for e in &s.grupo { let mut e = e.clone(); if s.marca { if let Some(x) = to.first() { e.contra = self.f(*x).id.clone(); } } self.put(i, t, &e); } }
        if s.limpia || s.limpia_dano { for &t in &team { if s.cerca > 0 && self.dist(i, t) > s.cerca { continue; } let n = self.f(t).effects.len(); self.c.fighters[t].effects.retain(|e| !Self::purges(&s, e)); if self.f(t).effects.len() < n { let m = format!("{} queda libre de estados.", self.f(t).name); self.c.say(m); } } }
        if !s.cura.is_empty() {
            let mut l: Vec<usize> = if s.solo { vec![i] } else if s.uno { one.into_iter().collect() } else { self.allies(i).into_iter().chain(self.fallen(i)).collect() };
            l.sort_by_key(|t| if self.f(*t).downed.is_some() { -1 } else { self.f(*t).hp * 100 / self.f(*t).hp_max });
            if !s.cura_grupo { l.truncate(1); }
            let mut x = self.throw(i, &s.cura);
            if !s.azar_pct.is_empty() { x = round_half(x, s.azar_pct[self.c.rng.die(s.azar_pct.len() as i64) as usize - 1]); }
            for t in l { self.heal(i, t, x); }
        }
        if !s.escudo.is_empty() { let x = self.throw(i, &s.escudo); for t in if s.escudo_grupo { self.allies(i) } else if s.uno { team.clone() } else { vec![i] } { self.shield(t, x); } if s.al_romper { let w = self.who(i); self.live[w].ready.insert(k, 9000); } }
        if s.revive_pct > 0 { if let Some(t) = self.fallen(i).into_iter().max_by_key(|t| self.f(*t).hp_max) { let w = self.who(i); let f = &mut self.c.fighters[t]; f.downed = None; f.hp = (f.hp_max * s.revive_pct / 100).max(1); self.out[w].healed += f.hp; let m = format!("{} se levanta con {} de vida.", f.name, f.hp); self.c.say(m); } }
        if s.vida_pct > 0 { let f = &mut self.c.fighters[i]; let x = f.hp_max * s.vida_pct / 100; f.hp_max += x; f.hp += x; }
        if s.enfria > 0 { if let Some(t) = self.cooling(i) { let w = self.who(t); if let Some(v) = self.live[w].ready.values_mut().filter(|v| **v < 900).max() { *v -= s.enfria; } } }
        if s.alarga > 0 { for t in self.allies(i) { if let Some(e) = self.c.fighters[t].effects.iter_mut().find(|e| !harmful(e) && e.turnos < 900 && e.usos == 0) { e.turnos += s.alarga; break; } } }
        if s.manda { if let Some((t, p)) = self.helper(i) { let n = self.f(t).name.clone(); self.c.say(format!("{n} ataca fuera de su turno.")); let was = self.f(t).used_regular; self.blow(t, &p)?; self.c.fighters[t].used_regular = was; } }
        if s.oculta == "total" { let roll = self.c.rng.die(20) + self.wit(i); self.hide(i, roll, 4, true); }
        if s.golpes > 0 { let w = self.who(i); self.live[w].quiet = s.no_rompe; self.swing_all(i, &s, to, false)?; self.live[w].quiet = false; }
        if s.golpes == 0 && s.empuja > 0 { for &t in to { if self.f(t).active() { self.shove(i, t, s.empuja); } } }
        if !s.enemigos.is_empty() { for &t in to {
            if !s.tira.is_empty() { let (a, b) = (self.throw(i, &format!("1d{}", s.tira)), self.throw(t, &format!("1d{}", if s.contra.is_empty() { "Constitución" } else { &s.contra }))); if a <= b { let x = self.f(t).name.clone(); self.c.say(format!("{x} lo resiste ({a} contra {b}).")); continue; } }
            for e in &s.enemigos { self.put(i, t, e); }
        } }
        let bard = self.mem(i).rasgos.cura_habilidad.clone();
        if !bard.is_empty() && s.hueco == "regular" { for t in self.allies(i) { let x = self.throw(i, &bard); self.heal(i, t, x); } }
        let song = self.traits(i).recita.clone();
        if !song.is_empty() && s.clase == "requiem" { for t in self.allies(i) { if t != i { self.put(i, t, &Effect { nombre: "Melodía Inspiradora".into(), turnos: 1, ataque: song.clone(), defensa: song.clone(), ..Default::default() }); } } }
        self.cause = was;
        Ok(())
    }
    /// Lo que un consumible hace a quien se lo queda.
    fn effects_of(&mut self, i: usize, s: &Skill) {
        for e in s.propio.iter().chain(&s.grupo) { self.put(i, i, e); }
        if !s.cura.is_empty() { let x = self.throw(i, &s.cura); self.heal(i, i, x); }
        if !s.escudo.is_empty() { let x = self.throw(i, &s.escudo); self.shield(i, x); }
    }

    /// Un ataque básico o de sacrificio.
    fn blow(&mut self, i: usize, p: &Plan) -> Res<()> {
        let (Do::Hit(k) | Do::Sacrifice(k)) = p.what else { return Ok(()) };
        let (w, m) = (self.who(i), self.mem(i).clone());
        let (s, t) = (&m.ataques[k], p.to[0]);
        let sac = matches!(p.what, Do::Sacrifice(_));
        let extra = if sac { join(&s.extra, &m.rasgos.sacrificio_extra) } else { s.extra.clone() };
        self.c.fighters[i].used_regular = true;
        self.cause = if sac { "Ataque de sacrificio".into() } else if s.name.is_empty() { s.stat.clone() } else { s.name.clone() };
        let near = self.dist(i, t) <= 1;
        let wide = self.f(i).effects.iter().any(|e| e.area && (e.con.is_empty() || e.con == s.stat));
        for x in 0..if m.rasgos.doble == s.stat && near { 2 } else { 1 } {
            let a = |b: bool| Attack { mode: if sac && x == 0 { "sacrificio" } else { "" }, area: b, ..Default::default() };
            let d = self.hit(i, t, &s.stat, &extra, &s.kind, a(wide), false)?;
            if d == 0 && self.f(t).active() && self.f(i).active() && self.f(i).effects.iter().any(|e| e.repite) {
                self.c.fighters[i].effects.retain(|e| !e.repite);
                let n = self.f(i).name.clone(); self.c.say(format!("{n} repite la tirada."));
                self.c.fighters[i].lose_turn = false;
                self.hit(i, t, &s.stat, &extra, &s.kind, a(wide), false)?;
            }
        }
        // Carnífice alcanza a un segundo objetivo; un ataque en área, a todos los que tenga a tiro.
        let more = self.targets(i, &s.stat, None, wide, 0).into_iter().filter(|x| *x != t).take(if wide { 16 } else if s.kind == "Carnífice" { 1 } else { 0 });
        for t in more.collect::<Vec<_>>() { self.hit(i, t, &s.stat, &extra, &s.kind, Attack { area: wide, ..Default::default() }, false)?; }
        self.expose(i);
        if sac {
            if !self.reckless(i) { self.wait(i, "sacrificio", 3); }
            *self.out[w].used.entry("Ataque de sacrificio".into()).or_default() += 1;
            if self.f(i).active() { self.c.fighters[i].effects.push(Effect { nombre: "Descubierto".into(), turnos: 2, vendido: true, ..Default::default() }); }
        }
        Ok(())
    }
    /* ---------- Sigilo ---------- */
    fn hidden(&self, i: usize) -> bool { self.live[self.who(i)].hid.is_some() }
    /// Su ataque contra `t` salta la defensa por venir desde el sigilo.
    fn sneaks(&self, i: usize, t: usize) -> bool { self.hidden(i) && !self.mem(t).rasgos.sigilo.centinela }
    fn wit(&self, i: usize) -> i64 { self.f(i).stat("Inteligencia") / int(self.r, "/desafio/puntos_por_modificador", 10).max(1) }
    /// Dados que suma al golpear desde el sigilo.
    fn ambush(&self, i: usize) -> String { join(&self.mem(i).rasgos.sigilo.golpe, if self.live[self.who(i)].hid.as_ref().is_some_and(|h| h.firm) { "1d10" } else { "" }) }
    fn bloody(&self, t: usize, s: &Skill, extra: &str) -> String { if !s.si_sangra.is_empty() && self.f(t).effects.iter().any(|e| e.nombre == "Sangrando") { join(extra, &s.si_sangra) } else { extra.into() } }
    /// Algún rival ve todo lo que tiene cerca.
    fn watched(&self, i: usize) -> bool { self.f(i).blocked(|e| e.sin_sigilo).is_some() || self.foes(i).iter().any(|t| { let k = self.mem(*t).rasgos.sigilo.ve_cerca; k > 0 && self.dist(i, *t) <= k }) }
    /// Dificultad con la que puede esconderse ahora mismo, si puede.
    fn cloak(&self, i: usize) -> Option<i64> {
        let s = &self.mem(i).rasgos.sigilo;
        if !s.entra || self.trato(i).sigilo == "nunca" || self.hidden(i) || self.f(i).cds.contains_key("sigilo") || self.live[self.who(i)].charge.is_some() || self.watched(i) { return None; }
        if s.dif > 0 { Some(s.dif) } else if self.k.hide > 0 { Some(self.k.hide) } else if s.siempre { Some(10) } else { None }
    }
    /// Probabilidad de esconderse.
    fn slinks(&self, i: usize, dc: i64) -> f64 { let s = &self.mem(i).rasgos.sigilo; odds(dc as f64 - s.mas as f64 - self.mean(i, &s.bono) - self.wit(i) as f64, s.ventaja) }
    /// Lo que hay que sacar para encontrar a `t`: superar su tirada, con 1 menos por cada turno que lleva escondido.
    fn cover_of(&self, t: usize) -> i64 { self.live[self.who(t)].hid.as_ref().map_or(0, |h| (if h.firm && h.loud { h.roll / 2 } else { h.roll }) + self.mem(t).rasgos.sigilo.oculto - h.turns + 1) }
    /// Puntos con los que busca: 20 de Inteligencia y 10 de Arcano, si los suma, son 30, o sea 1d20+3.
    fn eyes(&self, i: usize) -> i64 {
        let (f, s) = (self.f(i), &self.mem(i).rasgos.sigilo);
        let x = f.stat("Inteligencia");
        (if s.ve_destreza { x.max(f.stat("Destreza")) } else { x }) + s.ve_stat.split('+').filter_map(crate::docs::stat).map(|k| f.stat(k)).sum::<i64>()
    }
    fn finds(&self, i: usize, t: usize, dc: i64) -> f64 {
        let s = &self.mem(i).rasgos.sigilo;
        odds(dc as f64 - s.ve_mas as f64 - self.mean(i, &s.ve_bono) + self.mean(t, &self.mem(t).rasgos.sigilo.oculto_dado) - (self.eyes(i) / int(self.r, "/desafio/puntos_por_modificador", 10).max(1)) as f64, s.ve_ventaja)
    }
    /// Lo que vale estar escondido hasta su próximo turno: un golpe que salta la defensa y los que no recibe.
    fn lurk(&self, i: usize, roll: i64, left: f64) -> f64 {
        let foes = self.foes(i);
        let gain = self.mem(i).ataques.iter().flat_map(|s| foes.iter().map(move |t| (s, *t))).map(|(s, t)| {
            let now = self.est_as(i, t, &s.stat, &s.extra, false, false, &s.kind, true);
            let then = if self.mem(t).rasgos.sigilo.centinela { now } else { self.est_as(i, t, &s.stat, &join(&s.extra, &self.mem(i).rasgos.sigilo.golpe), false, true, &s.kind, true) };
            (self.worth(t, now), self.worth(t, then))
        }).fold((0.0, 0.0), |a: (f64, f64), b| (a.0.max(b.0), a.1.max(b.1)));
        let gain = (gain.1 - gain.0).max(0.0);
        if left < 2.0 { return gain * 0.4; }
        let found = foes.iter().map(|t| self.finds(*t, i, roll + 1 + self.mem(i).rasgos.sigilo.oculto)).fold(0.0, f64::max);
        // Si queda alguien a la vista, los golpes van a ese: solo compensa a quien está peor.
        let safe = if self.allies(i).iter().all(|x| *x == i || self.hidden(*x)) { self.total(&foes) * 0.9 } else { self.press(i) * if self.f(i).hp * 5 < self.f(i).hp_max * 2 { 0.6 } else { 0.15 } };
        gain * (1.0 - 0.6 * found) + safe * self.rate(i)
    }
    fn hide(&mut self, i: usize, roll: i64, left: i64, firm: bool) {
        let w = self.who(i);
        self.live[w].hid = Some(Hid { roll, left, firm, ..Default::default() });
        self.live[w].hides += 1;
        let m = format!("{} entra en sigilo.", self.f(i).name); self.c.say(m);
    }
    /// La acción de esconderse: un desafío de Inteligencia.
    fn sneak(&mut self, i: usize, dc: i64) {
        if let Some(k) = self.f(i).effects.iter().position(|e| e.traba) { self.c.fighters[i].effects.remove(k); let n = self.f(i).name.clone(); self.c.say(format!("{n} intenta esconderse, pero lo tenían previsto y no puede.")); return; }
        let s = self.mem(i).rasgos.sigilo.clone();
        let (w, more, st, n) = (self.who(i), s.mas + self.knack(i) + self.throw(i, &s.bono), self.f(i).stat("Inteligencia"), self.f(i).name.clone());
        let c = challenge(st, dc - more, s.ventaja.signum(), self.r, &mut self.c.rng);
        let roll = int(&c, "/total", 0) + more;
        *self.out[w].used.entry("Entrar en Sigilo".into()).or_default() += 1;
        if c["success"] == true { self.c.say(format!("{n} busca dónde esconderse: {roll} contra {dc}.")); self.hide(i, roll, 0, false); }
        else { self.c.say(format!("{n} no logra esconderse: {roll} contra {dc}.")); self.c.fighters[i].cds.insert("sigilo".into(), 3); }
        self.cause = String::new();
        if s.recarga > 0 { self.c.fighters[i].cds.insert("sigilo".into(), s.recarga + 1); }
    }
    /// Ha atacado: sale del sigilo, salvo que lo suyo aguante.
    fn expose(&mut self, i: usize) {
        let w = self.who(i);
        let quiet = self.live[w].quiet || std::mem::take(&mut self.memos[w].calm);
        let Some(h) = &mut self.live[w].hid else { return };
        if h.firm { h.loud = true; } else if !quiet { self.reveal(i); }
    }
    fn reveal(&mut self, t: usize) {
        let w = self.who(t);
        if self.live[w].hid.take().is_none() { return; }
        self.memos[w].bare = true;
        // Tres turnos de espera desde que sale; en su propio turno, el actual no cuenta.
        let cd = (3 + self.mem(t).rasgos.sigilo.espera).max(1) + i64::from(t == self.c.turn);
        let x = self.c.fighters[t].cds.entry("sigilo".into()).or_insert(0); *x = (*x).max(cd);
        let m = format!("{} sale del sigilo.", self.f(t).name); self.c.say(m);
        if let Some(k) = (0..self.mem(t).habilidades.len()).find(|k| self.mem(t).habilidades[*k].defensa == "senuelo" && self.can(t, *k)).filter(|_| !self.f(t).used_defense) {
            self.spend(t, k);
            self.c.fighters[t].used_defense = true;
            self.c.fighters[t].effects.push(Effect { nombre: "Señuelo".into(), turnos: 99, evita: true, ..Default::default() });
        }
    }
    /// Buscar a un rival escondido.
    fn seek(&mut self, i: usize, t: usize) {
        let (w, s) = (self.who(i), self.mem(i).rasgos.sigilo.clone());
        *self.out[w].used.entry("Detectar Sigilo".into()).or_default() += 1;
        let n = self.f(i).name.clone();
        if s.eco > self.live[w].cries && self.dist(i, t) <= 2 {
            self.live[w].cries += 1;
            self.c.say(format!("{n} descubre con su grito a quien se esconde cerca."));
            for x in self.foes(i) { if self.hidden(x) && self.dist(i, x) <= 2 { self.reveal(x); } }
            return;
        }
        let (dc, more, st) = (self.cover_of(t) + self.throw(t, &self.mem(t).rasgos.sigilo.oculto_dado.clone()), s.ve_mas + self.throw(i, &s.ve_bono), self.eyes(i));
        let c = challenge(st, dc - more, s.ve_ventaja.signum(), self.r, &mut self.c.rng);
        let (plus, all) = (int(&c, "/modifier", 0) + more, int(&c, "/total", 0) + more);
        let m = self.f(t).name.clone();
        if c["success"] == true { self.c.say(format!("{n} busca a {m} y lo encuentra: 1d20+{plus} = {all} contra {dc}.")); self.reveal(t); } else { self.c.say(format!("{n} busca a {m} y no lo encuentra: 1d20+{plus} = {all} contra {dc}.")); }
    }
    /// A quién buscar y cuánto vale hacerlo.
    fn hunt(&self, i: usize) -> Option<Plan> {
        let (gone, seen): (Vec<usize>, Vec<usize>) = self.foes(i).into_iter().partition(|t| self.hidden(*t));
        let s = &self.mem(i).rasgos.sigilo;
        gone.into_iter().map(|t| {
            let p = if s.eco > self.live[self.who(i)].cries && self.dist(i, t) <= 2 { 1.0 } else { self.finds(i, t, self.cover_of(t)) };
            Plan { what: Do::Seek(t), to: vec![t], walk: 0, value: p * (self.threat[t] * 0.5 + if seen.is_empty() { self.total(&self.allies(i)) } else { 0.0 }) }
        }).max_by(|a, b| a.value.total_cmp(&b.value))
    }
    /// Al acabar el turno se esconde quien puede hacerlo sin gastar su acción regular.
    fn vanish(&mut self, i: usize) {
        let w = self.who(i);
        if let Some(h) = &mut self.live[w].hid { if h.left > 0 { h.left -= 1; if h.left == 0 { self.reveal(i); } } return; }
        let s = self.mem(i).rasgos.sigilo.clone();
        if self.live[w].charge.is_some() || self.foes(i).is_empty() || self.watched(i) { return; }
        let minor = !self.f(i).used_minor && self.f(i).blocked(|e| e.sin_menor).is_none();
        if self.trato(i).sigilo == "nunca" { return; }
        if s.entra && s.gratis > 0 && self.live[w].hides >= s.gratis { self.live[w].hides = -1; let roll = self.c.rng.die(20) + self.wit(i); self.hide(i, roll, 0, false); return; }
        if !minor { return; }
        let prey = self.live[w].mark.filter(|_| self.live[w].struck).and_then(|p| (0..self.c.fighters.len()).find(|x| self.who(*x) == p));
        if let Some(k) = prey.and_then(|t| (0..self.mem(i).habilidades.len()).find(|k| { let s = &self.mem(i).habilidades[*k]; s.oculta == "tras_atacar" && self.can(i, *k) && self.beats(i, t, &s.mayor) })) {
            self.spend(i, k); self.c.fighters[i].used_minor = true;
            let roll = self.c.rng.die(20) + self.wit(i); self.hide(i, roll, 0, false);
        } else if s.menor { if let Some(dc) = self.cloak(i) { self.c.fighters[i].used_minor = true; self.sneak(i, dc); } }
    }

    /// Al acabar su turno: descanso de quien no atacó, presa a la que acecha y sigilo.
    fn rest(&mut self, i: usize) {
        self.salt(i);
        self.vanish(i);
        let (w, tr) = (self.who(i), self.mem(i).rasgos.clone());
        { let m = &mut self.memos[w]; if m.moved == 0 { m.still += 1 } else { m.still = 0 } }
        // Las flechas que nadie provocó caen sobre un rival al tercer turno.
        let (n, left, die) = self.memos[w].arrows;
        if die > 0 && (n == 0 || left <= 0) {
            if n > 0 { if let Some(t) = self.seen(i).into_iter().max_by(|a, b| self.threat[*a].total_cmp(&self.threat[*b])) { for _ in 0..n { if self.f(t).active() { let (a, d) = (self.c.rng.die(die as i64), { let x = self.f(t).faces("Constitución"); self.c.rng.die(x) }); if a > d { self.wound(i, t, a - d, "flecha suspendida"); self.put(i, t, &STUNNED); } } } } }
            self.memos[w].arrows = (0, 0, 0);
            if let Some(k) = self.m[w].habilidades.iter().position(|s| s.flechas > 0) { self.live[w].ready.insert(k, self.m[w].habilidades[k].cd + 1); }
        } else if die > 0 { self.memos[w].arrows.1 -= 1; }
        if self.f(i).armor == 0 { if let Some(k) = self.m[w].habilidades.iter().position(|s| s.al_romper) { if self.live[w].ready.get(&k).is_some_and(|v| *v > 900) { self.live[w].ready.insert(k, self.m[w].habilidades[k].cd + 1); } } }
        if tr.descanso > 0 && !self.live[w].struck { self.heal(i, i, tr.descanso); }
        if tr.acecho.1 > 0 {
            let alive = |b: &Self, p: usize| b.foes(i).iter().any(|t| b.who(*t) == p);
            match self.live[w].prey {
                Some((p, n)) if alive(self, p) => {
                    self.live[w].prey = Some((p, (n + 1).min(tr.acecho.1)));
                    if n >= 0 && n < tr.acecho.1 && self.foes(i).len() > 1 { if let Some(t) = self.foes(i).into_iter().find(|t| self.who(*t) == p) { let m = format!("La marca de {} sobre {} sube a {} de {}.", self.f(i).name, self.f(t).name, n + 1, tr.acecho.1); self.c.say(m); } }
                }
                _ => self.mark_prey(i, 0),
            }
        }
    }

    /// Elige a la presa a la que acechar: la que menos urge matar, porque será la última en recibir. Yendo por libre, la que más pesa.
    fn mark_prey(&mut self, i: usize, from: i64) {
        let w = self.who(i);
        let (free, want) = (self.trato(i).marca == "libre", self.trato(i).objetivo.strip_prefix('=').unwrap_or("").to_string());
        let weight = |a: usize| if !want.is_empty() && self.mem(a).grupo == want { f64::MAX } else if free { self.threat[a] * self.f(a).hp as f64 } else { -self.threat[a] / self.f(a).hp.max(1) as f64 };
        self.live[w].prey = self.foes(i).into_iter().max_by(|a, b| weight(*a).total_cmp(&weight(*b))).map(|t| (self.who(t), from));
        if from > 0 { if let Some((p, _)) = self.live[w].prey { if let Some(t) = (0..self.c.fighters.len()).find(|x| self.who(*x) == p) { let m = format!("{} marca a {} antes de empezar.", self.f(i).name, self.f(t).name); self.c.say(m); } } }
    }
    /// Un solo rival puede llevar la marca «Pacto Quebrado», y la elige el autor.
    fn pact(&mut self, i: usize) {
        let (die, who) = (self.traits(i).pacto.clone(), self.trato(i).pacto.clone());
        if die.is_empty() || who.is_empty() { return; }
        let Some(t) = (0..self.c.fighters.len()).find(|t| self.f(*t).side != self.f(i).side && self.mem(*t).grupo == who) else { return };
        let (id, m) = (self.f(t).id.clone(), format!("{} persigue a {}: Pacto Quebrado.", self.f(i).name, self.f(t).name));
        self.c.fighters[i].effects.push(Effect { nombre: "Vigía de los Pactos".into(), turnos: 999, ataque: die.clone(), con: "Arcano".into(), defensa: die, contra: id, ..Default::default() });
        self.c.say(m);
    }
    /// Turno 0: lo que se activa antes de empezar, sin gastar ninguna acción.
    fn prelude(&mut self) -> Res<()> {
        self.weigh();
        for i in 0..self.c.fighters.len() {
            if self.traits(i).acecho.1 > 0 { self.mark_prey(i, 1); }
            self.pact(i);
            for k in 0..self.mem(i).habilidades.len() {
                if !self.mem(i).habilidades[k].inicio { continue; }
                let left = self.left(i);
                if let Some(p) = self.judge(i, k, left) {
                    let (n, s) = (self.f(i).name.clone(), self.mem(i).habilidades[k].name.clone());
                    self.c.say(format!("{n} empieza con {s} activa."));
                    self.spend(i, k); self.cast(i, k, &p.to, true)?;
                    let w = self.who(i); if !self.m[w].habilidades[k].una { self.live[w].ready.remove(&k); }
                }
            }
            self.fire(i, Ev::Inicio, None);
        }
        self.cause = String::new();
        Ok(())
    }
    /// Lo mejor que puede hacer ahora con su acción regular.
    fn prospect(&self, i: usize, only: Option<&str>) -> f64 {
        let left = self.left(i); let m = self.mem(i);
        if self.f(i).blocked(|e| e.sin_atacar || e.sin_regular).is_some() { return 0.0; }
        self.strikes(i, only).into_iter().map(|p| p.value).chain((0..m.habilidades.len()).filter(|k| m.habilidades[*k].hueco == "regular" && m.habilidades[*k].golpes > 0 && self.can(i, *k)).filter_map(|k| self.judge(i, k, left)).map(|p| p.value)).fold(0.0, f64::max)
    }
    /// Esconderse con la acción menor y golpear desde el sigilo en el mismo turno, si así se gana algo.
    fn stalk(&mut self, i: usize, only: Option<&str>, over: f64) -> bool {
        let w = self.who(i);
        if !self.m[w].rasgos.sigilo.menor || self.trato(i).sigilo == "final" { return false; }
        let Some(dc) = self.cloak(i) else { return false };
        let now = self.prospect(i, only);
        self.live[w].hid = Some(Hid { roll: 20, ..Default::default() });
        let then = self.prospect(i, only);
        self.live[w].hid = None;
        let p = self.slinks(i, dc);
        if p * (then - now) <= over.max(0.5) { return false; }
        self.c.fighters[i].used_minor = true; self.sneak(i, dc);
        true
    }

    fn turn(&mut self) -> Res<()> {
        let i = self.c.turn;
        let w = self.who(i);
        let m = &self.m[w];
        { let luck = self.c.rng.die(97) as usize; let first = self.live[w].turns == 0; let n = &mut self.memos[w]; n.rested = !first && !n.attacked; n.attacked = false; n.moved = 0; n.bare = false; n.luck = luck; }
        self.cause = String::new();
        self.live[w].turns += 1; self.live[w].sap = false; self.live[w].struck = false;
        for v in self.live[w].ready.values_mut() { *v -= 1; }
        self.live[w].ready.retain(|_, v| *v > 0);
        self.fire(i, Ev::Turno, None);
        self.mood(i);
        self.wriggle(i);
        if m.rasgos.cada > 0 && self.live[w].turns % m.rasgos.cada == 0 { self.heal(i, i, m.rasgos.regenera); }
        if self.live[w].hid.is_some() {
            if self.watched(i) { self.reveal(i); } else { if let Some(h) = &mut self.live[w].hid { h.turns += 1; } if m.rasgos.sigilo.cura > 0 { self.heal(i, i, m.rasgos.sigilo.cura); } }
        }
        let tick: Vec<(String, String)> = self.f(i).effects.iter().filter(|e| !e.cura.is_empty()).map(|e| (e.cura.clone(), e.de.clone())).collect();
        for (e, de) in tick { let x = self.throw(i, &e); let by = self.c.fighters.iter().position(|f| f.id == de).unwrap_or(i); self.heal(by, i, x); }
        let sore: Vec<(String, String)> = self.f(i).effects.iter().filter(|e| !e.dano.is_empty()).map(|e| (e.nombre.clone(), e.dano.clone())).collect();
        for (n, e) in sore { let x = self.throw(i, &e); let who = self.f(i).name.clone(); self.c.say(format!("{who} pierde {x} de vida ({}).", n.to_lowercase())); self.c.damage(i, x, self.r); self.out[w].taken += x; self.memos[w].hurt += x; if self.f(i).downed.is_some() { self.fall(i); } }
        if !self.f(i).active() { return Ok(()); }
        // Autocacería: 1 es Fuerza (o su variante) y 2 es Arcano.
        let mut only: Option<String> = None;
        if m.auto && m.ataques.len() > 1 {
            let d = self.c.rng.die(2);
            self.out[w].rolls[d as usize - 1] += 1;
            let s = if d == 2 { "Arcano".to_string() } else { m.ataques.iter().map(|s| s.stat.clone()).find(|s| s != "Arcano").unwrap_or_default() };
            let n = self.f(i).name.clone();
            self.c.say(format!("{n} tira 1d2: {d}, ataque de {s}."));
            if m.ataques.iter().any(|x| x.stat == s) { only = Some(s); }
        }
        if let Some((n, k)) = self.live[w].charge {
            if n > 1 { self.live[w].charge = Some((n - 1, k)); return Ok(()); }
            self.live[w].charge = None;
            self.c.fighters[i].effects.retain(|e| !e.intocable && e.nombre != "Preparando");
            self.c.fighters[i].used_regular = true;
            self.weigh();
            let s = &m.habilidades[k];
            let mut to = self.seen(i);
            to.sort_by(|a, b| self.threat[*b].total_cmp(&self.threat[*a]));
            to.truncate(s.objetivos.max(s.alcanza).max(1) as usize);
            return self.cast(i, k, &to, true);
        }
        let stuck = |b: &Self| b.f(i).blocked(|e| e.sin_atacar || e.sin_regular || e.guarda).is_some();
        self.weigh();
        // Quien puede buscar como acción menor lo hace antes que nada.
        if m.rasgos.sigilo.ve_menor > 0 && !self.f(i).cds.contains_key("buscar") && self.f(i).blocked(|e| e.sin_menor).is_none() {
            if let Some(Plan { what: Do::Seek(t), .. }) = self.hunt(i) {
                self.c.fighters[i].used_minor = true; self.c.fighters[i].cds.insert("buscar".into(), m.rasgos.sigilo.ve_menor + 1);
                self.seek(i, t); self.weigh();
            }
        }
        // Primero la acción menor, que suele preparar el golpe.
        if !self.f(i).used_minor && self.f(i).blocked(|e| e.sin_menor).is_none() {
            let left = self.left(i);
            let mut best: Option<Plan> = None;
            for k in 0..m.habilidades.len() {
                if m.habilidades[k].hueco != "menor" || !self.can(i, k) { continue; }
                let s = &m.habilidades[k];
                // Una mejora para el próximo golpe no sirve si no puede darlo o si salió el otro tipo de ataque.
                let next = |e: &Effect| e.usos > 0 && (stuck(self) || only.as_ref().is_some_and(|o| !e.con.is_empty() && *o != e.con));
                if !s.propio.is_empty() && s.propio.iter().all(next) { continue; }
                let Some(p) = self.judge(i, k, left) else { continue };
                // En autocacería basta con que sirva; si no, se guarda hasta que rinda bien.
                let full: f64 = s.propio.iter().chain(&s.grupo).map(|e| if e.usos > 0 { 0.0 } else { (e.turnos as f64 / left).max(1.0) }).fold(1.0, f64::max);
                let bar = if m.auto || m.trato.habilidades == "pronto" { 0.5 } else { (if m.trato.habilidades == "reserva" { 2.5 } else { 1.0 }) * { let heal = if s.cura.is_empty() { 0.0 } else { self.mean(i, &s.cura) * 0.5 }; (0.12 * self.threat[i]).max(heal) * full.min(2.0) } };
                if p.value > bar && best.as_ref().is_none_or(|b| p.value > b.value) { best = Some(p); }
            }
            // Esconderse antes de pegar compite con las demás acciones menores.
            if self.stalk(i, only.as_deref(), best.as_ref().map_or(0.0, |p| p.value)) { best = None; self.weigh(); }
            if let Some(p) = best {
                // Si dar un paso es la única forma de atacar, el paso vale más.
                let need = !stuck(self) && { let l = self.strikes(i, only.as_deref()); !l.is_empty() && l.iter().all(|x| x.walk != 0) && l.iter().map(|x| x.value).fold(0.0, f64::max) > p.value };
                if !need { if let Do::Skill(k) = p.what { self.cast(i, k, &p.to, false)?; self.weigh(); } }
            }
        }
        let more = self.live[w].again; self.live[w].again = false;
        for _ in 0..if more { 2 } else { 1 } {
        if !self.f(i).active() || self.foes(i).is_empty() { return Ok(()); }
        if m.trato.huye > 0 && self.f(i).hp * 100 < self.f(i).hp_max * m.trato.huye && self.f(i).blocked(|e| e.sin_regular).is_none() && self.flee(i)? { self.c.fighters[i].used_regular = true; if self.memos[w].fled { self.out[w].fled += 1; } return Ok(()); }
        if self.f(i).blocked(|e| e.sin_regular).is_none() {
            let left = self.left(i);
            let mut skills: Vec<Plan> = (0..m.habilidades.len()).filter(|k| m.habilidades[*k].hueco == "regular" && self.can(i, *k) && (m.habilidades[*k].golpes == 0 || !stuck(self))).filter_map(|k| self.judge(i, k, left)).collect();
            // Esconderse y buscar también gastan la acción regular.
            if let Some(dc) = self.cloak(i).filter(|_| !m.rasgos.sigilo.menor) { let roll = dc.max(11 + self.wit(i)); skills.push(Plan { what: Do::Hide, to: vec![], walk: 0, value: self.slinks(i, dc) * self.lurk(i, roll, left) }); }
            let blind = self.foes(i).iter().all(|t| self.hidden(*t));
            if !self.f(i).cds.contains_key("detectar") && (blind || !m.auto) { skills.extend(self.hunt(i)); }
            let mut hits = if stuck(self) { vec![] } else { self.strikes(i, only.as_deref()) };
            let top = |l: &mut Vec<Plan>| { l.sort_by(|a, b| b.value.total_cmp(&a.value)); if l.is_empty() { None } else { Some(l.remove(0)) } };
            let (s, h) = (top(&mut skills), top(&mut hits));
            // En autocacería la habilidad sale en cuanto sirve de algo; si no, solo si es lo que más rinde.
            let p = match (s, h) { (Some(s), Some(h)) => if ((m.auto || m.trato.habilidades == "pronto") && s.value > 0.5) || s.value > h.value * if m.trato.habilidades == "reserva" { 1.35 } else { 1.0 } { Some(s) } else { Some(h) }, (s, h) => h.or(s) };
            match p {
                Some(p) => {
                    self.walk(i, p.walk)?;
                    match p.what {
                        Do::Skill(k) => self.cast(i, k, &p.to, false)?,
                        Do::Hide => { self.c.fighters[i].used_regular = true; if let Some(dc) = self.cloak(i) { self.sneak(i, dc); } }
                        Do::Seek(t) => { self.c.fighters[i].used_regular = true; self.c.fighters[i].cds.insert("detectar".into(), 2); self.seek(i, t); }
                        _ => self.blow(i, &p)?,
                    }
                }
                None if stuck(self) || self.foes(i).iter().all(|t| self.f(*t).effects.iter().any(|e| e.intocable) || self.hidden(*t)) => if !self.f(i).cds.contains_key("defensa_absoluta") { self.c.fighters[i].absolute = true; self.wait(i, "defensa_absoluta", 3); let n = self.f(i).name.clone(); self.c.say(format!("{n} se centra en defender.")); },
                None => {
                    // Nadie a su alcance: se acerca.
                    let mut go = 0;
                    if m.trato.distancia == "quieto" { continue; }
                    if !self.f(i).used_minor && self.f(i).blocked(|e| e.sin_menor).is_none() { go += self.stride(i); self.c.fighters[i].used_minor = true; }
                    let strong = !self.f(i).cds.contains_key("acercar");
                    if strong { go += self.c.rng.die(2) * m.rasgos.mueve.max(1); self.wait(i, "acercar", 2); self.c.fighters[i].used_regular = true; }
                    if go > 0 { self.go(i, false, go, strong)?; }
                }
            }
        }
        }
        // Defenderse del todo sin dejar de atacar.
        if m.rasgos.absoluta_ataca && self.f(i).active() && !self.f(i).cds.contains_key("defensa_absoluta") && !self.foes(i).is_empty() && self.press(i) > self.f(i).hp_max as f64 * 0.03 { let x = self.cd(i, "defensa_absoluta", 3); let f = &mut self.c.fighters[i]; f.absolute = true; f.cds.insert("defensa_absoluta".into(), x + 1); let n = format!("{} levanta su defensa absoluta sin dejar de atacar.", f.name); self.c.say(n); *self.out[w].used.entry("Defensa absoluta".into()).or_default() += 1; }
        // Quien pelea a distancia usa el paso libre para salir del cuerpo a cuerpo.
        if !m.auto && self.f(i).active() && !self.f(i).used_minor && self.walks(i).contains(&-1) && !self.foes(i).is_empty() {
            let (lo, hi) = self.reach(i, &self.best_strike(i).0);
            let want = m.trato.distancia.as_str();
            if (lo > 0 && want != "cerca") || want == "lejos" { let d = self.foes(i).iter().map(|t| self.dist(i, *t)).min().unwrap_or(0); if d < hi && d <= 2 { if m.rasgos.aleja_menor && d + 2 <= hi && !self.f(i).cds.contains_key("alejar") { self.c.fighters[i].used_minor = true; let x = self.c.rng.die(2) * m.rasgos.aleja.max(1) * m.rasgos.mueve.max(1); self.wait(i, "alejar", 3); self.go(i, true, x, true)?; } else { self.walk(i, -1)?; } } }
        }
        Ok(())
    }
    /// Un combate entero: bando que gana, si gana alguno.
    fn run(&mut self, max: i64) -> Res<Option<usize>> {
        self.c.start()?;
        if self.m.iter().any(|m| m.rasgos.primero) { let m = self.m; self.c.fighters.sort_by_key(|f| !m[f.id.parse::<usize>().unwrap_or(0)].rasgos.primero); }
        for i in 0..self.c.fighters.len() { let e = self.mem(i).rasgos.escudo.clone(); if !e.is_empty() { self.c.fighters[i].armor = self.throw(i, &e); } }
        self.prelude()?;
        loop {
            let alive = |s: &str| self.c.fighters.iter().any(|f| f.side == s && f.active());
            match (alive("A"), alive("B")) { (true, false) => return Ok(Some(0)), (false, true) => return Ok(Some(1)), (false, false) => return Ok(None), _ => {} }
            while (self.curve.len() as i64) < self.c.round.min(41) { let life = |s: &str| self.c.fighters.iter().filter(|f| f.side == s && f.active()).map(|f| f.hp).sum::<i64>(); let x = [life("A"), life("B")]; self.curve.push(x); }
            if self.c.round > max { return Ok(None); }
            let i = self.c.turn;
            if self.f(i).active() { self.turn()?; if self.f(i).active() { self.rest(i); } }
            let w = self.who(i);
            if let Some(n) = self.live[w].stand { if self.f(i).hp > 1 { self.live[w].stand = None } else if n <= 1 { self.live[w].stand = None; self.c.damage(i, 1, self.r); } else { self.live[w].stand = Some(n - 1) } }
            let up: Vec<(usize, i64)> = (0..self.c.fighters.len()).filter(|x| self.f(*x).active()).map(|x| (x, self.f(x).hp)).collect();
            if up.is_empty() || self.c.end_turn(self.r).is_err() { return Ok(None); }
            for (x, hp) in up { let w = self.who(x); let y = (hp - self.f(x).hp).max(0); self.out[w].taken += y; self.memos[w].hurt += y; if y > 0 { self.mood(x); self.fire(x, Ev::VidaBaja, None); } if self.f(x).downed.is_some() { self.fall(x); } }
        }
    }
}
/// Probabilidad de que 1d20 llegue a `need`, con ventaja o desventaja. El 1 siempre falla y el 20 siempre acierta.
fn odds(need: f64, mode: i64) -> f64 { let p = ((21.0 - need) / 20.0).clamp(0.05, 0.95); match mode.signum() { 1 => 1.0 - (1.0 - p) * (1.0 - p), -1 => p * p, _ => p } }
/// Parte de la cura que sale de media cuando se decide a suertes.
fn luck(s: &Skill) -> f64 { if s.azar_pct.is_empty() { 1.0 } else { s.azar_pct.iter().sum::<i64>() as f64 / s.azar_pct.len() as f64 / 100.0 } }
fn die_mv(f: &Fighter, s: &str) -> (f64, f64) { let Some(s) = crate::docs::stat(s) else { return (0.0, 0.0) }; let (n, x) = (f.dice_n(s) as f64, f.faces(s) as f64); (n * (x + 1.0) / 2.0 + f.fixed(s) as f64, n * (x * x - 1.0) / 12.0) }
fn join(a: &str, b: &str) -> String { match (a.is_empty(), b.is_empty()) { (true, _) => b.into(), (_, true) => a.into(), _ => format!("{a}+{b}") } }
fn harmful(e: &Effect) -> bool { e.lento > 0 || e.traba || e.sin_atacar || e.sin_regular || e.sin_menor || e.sin_alejar || e.sin_sigilo || e.sin_defensa || e.vendido || e.peor || e.ciego || e.vida_pct > 0 || e.stat_pct > 0 || e.defensa_pct > 0 || !e.menos_ataque.is_empty() || !e.menos_defensa.is_empty() || !e.dano.is_empty() || !e.obliga.is_empty() }
/// La estadística que más conviene debilitar: con la que mejor ataca.
fn stat_of(f: &Fighter) -> &'static str { STATS.into_iter().filter(|s| *s != "Constitución").max_by_key(|s| f.dice_n(s) * f.faces(s) + f.fixed(s)).unwrap_or("Fuerza") }

fn fight<'a>(m: &'a [Member], k: &'a Known, seed: u64, r: &'a Value) -> Res<Battle<'a>> {
    let mut c = Combat::new(seed);
    c.lab = true;
    for (n, x) in m.iter().enumerate() {
        let mut f = Fighter { id: n.to_string(), hp: x.fighter.hp_max, ..x.fighter.clone() };
        f.effects = x.estados.iter().map(|e| Effect { turnos: 9999, ..e.clone() }).collect();
        if !x.rasgos.inmune.is_empty() { let l: Vec<&String> = x.rasgos.inmune.iter().collect(); for k in r["tipos_de_dano"].as_object().into_iter().flat_map(|o| o.keys()) { if l.iter().any(|y| *y == "todo" || *y == k) { f.immune.insert(k.clone(), 9999); } } }
        // Rasgos que cuentan desde el principio, propios o de alguien del bando.
        let team = |f: &dyn Fn(&Traits) -> i64| m.iter().filter(|y| y.fighter.side == x.fighter.side).map(|y| f(&y.rasgos)).max().unwrap_or(0);
        f.ini += x.rasgos.iniciativa + team(&|t| t.iniciativa_grupo);
        f.resist = x.rasgos.resiste_pct; f.reduce += x.rasgos.reduce;
        let mine = f.stat("Fuerza");
        let cut = m.iter().filter(|y| y.rasgos.imponente && y.fighter.side != x.fighter.side).map(|y| ((y.fighter.stat("Fuerza") - mine) / 2).clamp(0, 10)).max().unwrap_or(0);
        if cut > 0 { let v = f.stats.entry("Fuerza".into()).or_insert(1); *v = (*v - cut).max((*v).min(5)); }
        c.add(f)?;
    }
    Ok(Battle { k, c, m, live: vec![Live::default(); m.len()], memos: vec![Memo::default(); m.len()], cause: String::new(), curve: vec![], out: vec![Side::default(); m.len()], r, threat: vec![], weighed: -1 })
}

/// Repite el combate y resume quién gana, cuánto dura y qué hace cada uno.
/// `hide`: dificultad de esconderse en ese lugar; 0 si no hay dónde.
pub fn battle(m: &[Member], runs: usize, seed: u64, hide: i64, r: &Value) -> Res<Value> {
    if !(1..=5000).contains(&runs) { return err("Entre 1 y 5.000 combates."); }
    if m.len() > 16 { return err("Hasta 16 combatientes a la vez."); }
    for s in ["A", "B"] { if !m.iter().any(|x| x.fighter.side == s) { return err("Hace falta al menos un combatiente en cada bando."); } }
    for x in m { if x.ataques.is_empty() { return err(format!("{} no tiene ningún ataque.", x.fighter.name)); }
        for a in &x.ataques { if !STATS.contains(&a.stat.as_str()) || (!a.kind.is_empty() && r["tipos_de_dano"].get(&a.kind).is_none()) { return err(format!("El ataque «{}» de {} no es válido.", a.name, x.fighter.name)); } } }
    let mut rng = Rng(seed);
    let known = Known::new(m, r, hide);
    let (mut wins, mut games, mut all) = ([0usize; 3], vec![], vec![(Side::default(), 0usize, 0i64); m.len()]);
    let (mut curve, mut ends): (Vec<[i64; 3]>, Vec<(usize, i64, i64)>) = (vec![], vec![]);
    for _ in 0..runs {
        let s = rng.die(i64::MAX) as u64;
        let mut b = fight(m, &known, s, r)?;
        let win = b.run(100)?;
        wins[win.unwrap_or(2)] += 1;
        games.push((b.c.round, win, s));
        for (k, x) in b.curve.iter().enumerate() { if curve.len() <= k { curve.push([0i64; 3]); } curve[k][0] += x[0]; curve[k][1] += x[1]; curve[k][2] += 1; }
        let last: Vec<i64> = ["A", "B"].iter().map(|s| b.c.fighters.iter().filter(|f| f.side == *s && f.active()).map(|f| f.hp).sum()).collect();
        ends.push((b.curve.len(), last[0], last[1]));
        for f in &b.c.fighters {
            let k: usize = f.id.parse().unwrap_or(0);
            let (t, up, hp) = &mut all[k];
            let o = &b.out[k];
            t.dealt += o.dealt; t.taken += o.taken; t.healed += o.healed; t.kills += o.kills; t.tries += o.tries; t.lands += o.lands; t.crits += o.crits; t.dodges += o.dodges; t.top = t.top.max(o.top); t.fled += o.fled;
            for (n, x) in &o.by { *t.by.entry(n.clone()).or_default() += x; }
            for j in 0..2 { t.rolls[j] += o.rolls[j]; }
            for (n, x) in &o.with { *t.with.entry(n.clone()).or_default() += x; }
            for (n, x) in &o.used { *t.used.entry(n.clone()).or_default() += x; }
            if f.active() { *up += 1; *hp += f.hp; }
        }
    }
    let mut rounds: Vec<i64> = games.iter().map(|g| g.0).collect();
    rounds.sort();
    let pct = |p: usize| rounds[(rounds.len() * p / 100).min(rounds.len() - 1)];
    let w = ((pct(98) - pct(0)) / 14).max(1);
    let mut hist = BTreeMap::new();
    for x in &rounds { *hist.entry((x / w * w).min(pct(98))).or_insert(0usize) += 1; }
    // De muestra, un combate corriente: gana quien suele ganar y dura lo que suele durar.
    let usual = (0..3).max_by_key(|k| wins[*k]).unwrap_or(0);
    let g = games.iter().filter(|g| g.1.unwrap_or(2) == usual).min_by_key(|g| (g.0 - pct(50)).abs()).unwrap();
    let mut b = fight(m, &known, g.2, r)?;
    b.run(100)?;
    let n = runs as f64;
    // Vida media de cada bando al empezar cada ronda; los combates ya acabados cuentan con lo que les quedó.
    let full: Vec<f64> = ["A", "B"].iter().map(|s| m.iter().filter(|x| x.fighter.side == *s).map(|x| x.fighter.hp_max).sum::<i64>().max(1) as f64).collect();
    let shown = (pct(90) as usize + 1).min(curve.len());
    let life: Vec<Value> = (0..shown).map(|k| { let done = ends.iter().filter(|e| e.0 <= k); let (a, b) = done.fold((0, 0), |s, e| (s.0 + e.1, s.1 + e.2)); json!([(curve[k][0] + a) as f64 / n / full[0], (curve[k][1] + b) as f64 / n / full[1]]) }).collect();
    Ok(json!({"runs": runs, "seed": seed.to_string(), "wins": wins, "rounds": {"p10": pct(10), "median": pct(50), "p90": pct(90)}, "curve": life, "histogram": hist.into_iter().map(|(k, v)| json!([k, v])).collect::<Vec<_>>(),
        "members": m.iter().zip(&all).map(|(x, (s, up, hp))| json!({"name": x.fighter.name, "side": x.fighter.side, "grupo": x.grupo, "auto": x.auto, "hp_max": x.fighter.hp_max, "alive": *up as f64 / n, "hp": *hp as f64 / (*up).max(1) as f64, "dealt": s.dealt as f64 / n, "taken": s.taken as f64 / n, "healed": s.healed as f64 / n, "kills": s.kills as f64 / n, "rolls": s.rolls, "tries": s.tries as f64 / n, "lands": s.lands as f64 / n, "crits": s.crits as f64 / n, "dodges": s.dodges as f64 / n, "top": s.top, "fled": s.fled as f64 / n, "by": s.by.iter().map(|(k, v)| json!([k, *v as f64 / n])).collect::<Vec<_>>(), "with": s.with.iter().map(|(k, v)| json!([k, *v as f64 / n])).collect::<Vec<_>>(), "used": s.used.iter().map(|(k, v)| json!([k, *v as f64 / n])).collect::<Vec<_>>()})).collect::<Vec<_>>(),
        "sample": {"winner": g.1, "rounds": g.0, "log": b.c.log}}))
}
