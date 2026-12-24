//! Lo que solo cuenta a veces: bonos con condición, respuestas a lo que pasa, plazos de los estados y cómo se comporta cada uno.
use super::*;

/// Cómo quiere el autor que pelee. Lo vacío es lo normal.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Trato {
    /// agresivo, prudente o apoyo.
    pub estilo: String,
    /// A quién ataca: debil, fuerte, cerca, venganza, azar o `=grupo` para uno concreto.
    pub objetivo: String,
    /// cerca, lejos o quieto.
    pub distancia: String,
    /// nunca, convenga o siempre. Las criaturas, vacío, no lo hacen salvo que una habilidad lo permita.
    pub esquiva: String, pub sacrificio: String,
    /// antes (de atacar), final (al acabar el turno) o nunca.
    pub sigilo: String,
    /// pronto (en cuanto sirvan) o reserva (solo cuando rindan mucho).
    pub habilidades: String,
    /// Cura solo a quien baje de esta parte (%) de su vida e intenta escapar al bajar de esta otra; 0: no se mira.
    pub cura_desde: i64, pub huye: i64,
    /// Recibir golpes por un compañero: nunca, siempre o, vacío, cuando lo salva.
    pub protege: String,
    /// Con quien acumula cargas sobre un marcado: libre (pega a quien le convenga) o, vacío, pega a otro hasta tenerlas todas.
    pub marca: String,
    /// Grupo del rival marcado como «Pacto Quebrado». Vacío: nadie.
    pub pacto: String,
}
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum En { #[default] Ataque, Defensa, Reduce, Critico, Suelo, SueloDefensa }
/// Condiciones. `n` es el umbral; las que cuentan dan un dado por cada una.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Si { #[default] Siempre, VidaBajo, VidaSobre, VidaLlena, VidaFalta, VidaFaltaPct, Dano, Intacto, RivalMasVida, RivalBajo, RivalEstado, RivalLento, RivalVeneno, Bestia, Persona, RivalSolo, RivalManso, RivalNuevo, RivalRepite, RivalOcupado,
    Aliados, UnicoRival, Ultimo, Lejos, Cerca, Primera, Quieto, Movido, Caidos, Fallos, TrasFallar, Seguidos, Cambio, SinAtacar, Turno, Beneficio, Marcado, Clases, Derrotados }
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Bono { pub en: En, pub si: Si, pub n: i64, pub min: i64, pub max: i64, pub dado: String, pub con: String, pub una: bool }
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Ev { #[default] Inicio, Turno, Derroto, Recibo, ReciboCritico, Defiendo, DefiendoCritico, Esquivo, Critico, Impacto, Fallo, CaeAliado, Curo, MeCuran, VidaBaja, Aguanto, Caigo, Pifia, PifiaRival, Estado, CuranAliado, Alejo }
/// Cuando pasa `cuando`, ocurre lo demás. `cac`: 1 solo de cerca, 2 solo de lejos. `cada`: una de cada tantas veces.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Al { pub cuando: Ev, pub una: bool, pub turno: bool, pub cac: i64, pub cada: i64, pub n: i64, pub cerca: i64, pub bestia: bool,
    pub cura: String, pub cura_grupo: String, pub dano: String, pub dano_area: String, pub a_mi: Vec<Effect>, pub a_el: Vec<Effect>, pub a_grupo: Vec<Effect>,
    /// Vida temporal y su tope por combate, metros que empuja, recarga que quita a las habilidades de una clase y estado malo que se quita.
    pub vida: i64, pub tope: i64, pub empuja: i64, pub enfria: i64, pub enfria_de: String, pub quita: bool, pub esconde: i64,
    /// Metros de más la próxima vez que ande; `a_el` llega a todos los rivales a esos metros.
    pub anda: i64, pub a_todos: i64 }
/// Turnos que cambia un tipo de estado. `mio`: en los que él pone; si no, en los que recibe. `min`: solo si duran al menos eso.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Plazo { pub clase: String, pub mas: i64, pub mio: bool, pub min: i64, pub dano: i64 }
/// Estado que lleva solo mientras está por debajo de esa parte (%) de su vida.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Mientras { pub n: i64, pub estado: Effect }

/// Memoria de lo que ha ido pasando, para las condiciones.
#[derive(Clone, Default)]
pub(super) struct Memo {
    pub spent: Vec<usize>, pub fired: BTreeMap<usize, (i64, i64)>, pub given: BTreeMap<usize, i64>,
    pub seen: Vec<usize>, pub aimed: Option<usize>, pub row: i64, pub missed: Option<usize>, pub dodged: i64, pub attacked: bool, pub rested: bool, pub moved: i64, pub still: i64,
    pub by: Option<usize>, pub by_row: i64, pub defended: bool, pub hurt: i64, pub lost: i64, pub trick: i64, pub bare: bool, pub tried: bool, pub calm: bool, pub charges: i64, pub mark: Option<usize>, pub arrows: (i64, i64, usize), pub luck: usize, pub rerolls: i64, pub saved: i64, pub fled: bool, pub fenix: bool, pub fallen: bool, pub mirrored: bool, pub cured: bool, pub steps: i64,
}
pub(super) fn times(k: i64, d: &str) -> String {
    if k == 1 { return d.into(); }
    if let Ok(x) = d.parse::<i64>() { return (x * k).to_string(); }
    if let Some(f) = d.strip_prefix("1d").filter(|f| f.chars().all(|c| c.is_ascii_digit())) { return format!("{k}d{f}"); }
    vec![d; k.max(0) as usize].join("+")
}
/// ¿Es un estado de esa clase?
pub(super) fn is_a(e: &Effect, class: &str) -> bool {
    let named = |l: &[&str]| l.iter().any(|x| e.nombre.starts_with(x));
    match class {
        "todo" => harmful(e), "dano" => e.vida_pct > 0 || !e.dano.is_empty(), "porcentual" => e.vida_pct > 0,
        "sangrado" => named(&["Sangrando"]), "veneno" => named(&["Envenenado"]), "quemadura" => named(&["Quemado", "Quemadura", "En llamas"]), "frio" => named(&["Inmovilizado", "Congelado"]),
        "movilidad" => e.sin_alejar || e.lento > 0 || e.traba || named(&["Inmovilizado", "Retenido", "Atrapado"]), "aturdir" => e.sin_atacar || e.sin_regular || named(&["Desorientado", "Aturdido"]), "ceguera" => e.ciego,
        "stats" => e.stat_pct > 0 || e.defensa_pct > 0, "mental" => named(&["Provocado", "Confuso", "En pánico", "Distraído", "Desorientado", "Embriagado", "Desmoralizado"]),
        _ => false,
    }
}
fn stunned(e: &Effect) -> bool { e.sin_atacar || e.sin_regular }

impl<'a> Battle<'a> {
    pub(super) fn traits(&self, i: usize) -> &'a Traits { let m = self.m; &m[self.who(i)].rasgos }
    pub(super) fn trato(&self, i: usize) -> &'a Trato { let m = self.m; &m[self.who(i)].trato }
    pub(super) fn memo(&self, i: usize) -> &Memo { &self.memos[self.who(i)] }
    pub(super) fn note(&mut self, i: usize) -> &mut Memo { let w = self.who(i); &mut self.memos[w] }
    fn near(&self, i: usize, m: i64) -> i64 { self.allies(i).iter().filter(|x| **x != i && self.dist(i, **x) <= m).count() as i64 }
    /// Cuántas veces cuenta un bono ahora mismo.
    fn count(&self, i: usize, t: usize, b: &Bono) -> i64 {
        let (f, r, me, wt) = (self.f(i), self.f(t), self.memo(i), self.who(t));
        let yes = |x: bool| i64::from(x);
        let k = match b.si {
            Si::Siempre => 1,
            Si::VidaBajo => yes(f.hp * 100 < f.hp_max * b.n), Si::VidaSobre => yes(f.hp * 100 > f.hp_max * b.n), Si::VidaLlena => yes(f.hp >= f.hp_max),
            Si::VidaFalta => (f.hp_max - f.hp).max(0) / b.n.max(1), Si::VidaFaltaPct => (f.hp_max - f.hp).max(0) * 100 / f.hp_max.max(1) / b.n.max(1),
            Si::Dano => me.hurt / b.n.max(1), Si::Intacto => yes(me.hurt == 0),
            Si::RivalMasVida => yes(r.hp_max > f.hp_max), Si::RivalBajo => yes(r.hp * 100 < r.hp_max * b.n), Si::RivalEstado => yes(r.effects.iter().any(harmful)),
            Si::RivalLento => yes(r.effects.iter().any(|e| is_a(e, "movilidad"))), Si::RivalVeneno => yes(r.effects.iter().any(|e| is_a(e, "veneno"))),
            Si::Bestia => yes(self.mem(t).bestia), Si::Persona => yes(!self.mem(t).bestia), Si::RivalSolo => yes(self.near(t, 2) == 0),
            Si::RivalManso => yes(self.memo(t).aimed != Some(self.who(i)) || !self.memo(t).attacked), Si::RivalNuevo => yes(!me.seen.contains(&wt)),
            Si::RivalRepite => yes(me.by == Some(wt) && me.by_row >= 1), Si::RivalOcupado => yes(self.memo(t).aimed.is_some_and(|x| x != self.who(i))),
            Si::Aliados => { let k = self.near(i, b.n); if k >= b.min { if b.min > 0 { 1 } else { k } } else { 0 } }
            Si::UnicoRival => yes(self.foes(i).len() == 1), Si::Ultimo => yes(self.allies(i).len() == 1 && me.lost > 0),
            Si::Lejos => yes(self.dist(i, t) >= b.n), Si::Cerca => yes(self.dist(i, t) <= b.n),
            Si::Primera => yes(if b.en == En::Ataque { me.seen.is_empty() } else { !me.defended }),
            Si::Quieto => if b.max > 1 { me.still } else { yes(me.moved == 0) }, Si::Movido => yes(me.moved >= b.n.max(1)),
            Si::Caidos => me.lost, Si::Fallos => me.dodged, Si::TrasFallar => yes(me.missed == Some(wt)), Si::Seguidos => if me.aimed == Some(wt) { me.row } else { 0 }, Si::Cambio => yes(me.row > 0 && me.aimed.is_some_and(|x| x != wt)),
            Si::SinAtacar => yes(me.rested), Si::Turno => yes(self.live[self.who(i)].turns <= b.n), Si::Beneficio => yes(f.effects.iter().any(|e| !harmful(e) && e.turnos < 900)),
            Si::Marcado => yes(me.mark == Some(wt)), Si::Derrotados => self.live[self.who(i)].beaten,
            Si::Clases => { let own = self.mem(i).clase.as_str(); self.allies(i).iter().filter(|x| **x != i && !self.mem(**x).clase.is_empty() && self.mem(**x).clase != own).count() as i64 }
        };
        if b.max > 0 { k.min(b.max) } else { k.min(9) }
    }
    /// Los bonos con condición de `i` contra `t`, con qué ataca o se defiende.
    pub(super) fn when(&self, i: usize, t: usize, en: En, stat: &str, out: &mut Vec<String>) {
        for (n, b) in self.traits(i).bonos.iter().enumerate() {
            if b.en != en || (!b.con.is_empty() && b.con != stat) || (b.una && self.memo(i).spent.contains(&n)) { continue; }
            let k = self.count(i, t, b);
            if k > 0 { out.push(times(k, &b.dado)); }
        }
    }
    /// Lo mismo cuando es una cifra: daño que deja de recibir o crítico que gana.
    pub(super) fn plus(&self, i: usize, t: usize, en: En, stat: &str) -> i64 {
        if self.traits(i).bonos.is_empty() { return 0; }
        let mut l = vec![]; self.when(i, t, en, stat, &mut l);
        l.iter().map(|x| x.parse::<i64>().unwrap_or(0)).sum()
    }
    /// Gasta los que solo sirven una vez.
    pub(super) fn used_up(&mut self, i: usize, t: usize, en: En, stat: &str) {
        let done: Vec<usize> = self.traits(i).bonos.iter().enumerate().filter(|(_, b)| b.una && b.en == en && (b.con.is_empty() || b.con == stat) && self.count(i, t, b) > 0).map(|(n, _)| n).collect();
        self.note(i).spent.extend(done);
    }
    /// Ajusta un estado a quien lo pone y a quien lo recibe. Falso: no le afecta.
    pub(super) fn season(&self, i: usize, t: usize, e: &mut Effect) -> bool {
        let tr = self.traits(t);
        if !harmful(e) { if e.turnos >= 2 && e.turnos < 900 && e.usos == 0 { e.turnos += tr.mejoras; } return true; }
        if tr.inmune_a.iter().any(|c| if c == "breve" { e.turnos <= 1 } else { is_a(e, c) }) { return false; }
        if tr.degenera && e.stat_pct == 25 { e.stat_pct = 50; }
        if e.turnos < 900 {
            for (l, mine) in [(&self.traits(i).plazos, true), (&tr.plazos, false)] { for p in l { if p.mio != mine || e.turnos < p.min || !is_a(e, &p.clase) { continue; } e.turnos = (e.turnos + p.mas).max(1); if p.dano != 0 { e.dano = join(&e.dano, &p.dano.to_string()); } } }
        }
        for c in &tr.mitades { if is_a(e, c) { e.parte = 50; } }
        true
    }
    /// Lo que solo lleva mientras está malherido, y los pactos que se rompen por lo mismo.
    pub(super) fn mood(&mut self, i: usize) {
        let l = self.traits(i);
        if l.mientras.is_empty() && !self.f(i).effects.iter().any(|e| e.rompe > 0) { return; }
        let f = &mut self.c.fighters[i];
        let (hp, max) = (f.hp * 100, f.hp_max);
        f.effects.retain(|e| e.rompe == 0 || hp >= max * e.rompe);
        for m in &l.mientras {
            let has = f.effects.iter().any(|e| e.nombre == m.estado.nombre);
            if hp < max * m.n { if !has { let mut e = Effect { turnos: 9999, ..m.estado.clone() }; if e.stat.as_deref() == Some("mejor") { e.stat = Some(stat_of(f).into()); } f.effects.push(e); } } else if has { f.effects.retain(|e| e.nombre != m.estado.nombre); }
        }
    }
    /// Daño sin defensa que `i` le hace a `t` fuera de un ataque.
    pub(super) fn wound(&mut self, i: usize, t: usize, x: i64, why: &str) {
        if x <= 0 || !self.f(t).active() { return; }
        let m = format!("{} recibe {x} de daño ({why}).", self.f(t).name); self.c.say(m);
        let (wi, wt) = (self.who(i), self.who(t));
        self.c.damage(t, x, self.r);
        self.out[wi].dealt += x; self.out[wt].taken += x; self.note(t).hurt += x;
        *self.out[wi].by.entry(why.to_string()).or_default() += x;
        if self.f(t).downed.is_some() { self.fall(t); }
        if self.f(t).downed.is_some() { self.out[wi].kills += 1; self.live[wi].beaten += 1; }
        self.mood(t);
    }
    /// Lo que responde `i` cuando pasa algo; `o` es quien lo provoca.
    pub(super) fn fire(&mut self, i: usize, ev: Ev, o: Option<usize>) {
        let l = self.traits(i);
        if l.al.is_empty() { return; }
        for (n, a) in l.al.iter().enumerate().filter(|(_, a)| a.cuando == ev) {
            if !self.f(i).active() && !matches!(ev, Ev::Caigo) { return; }
            if a.bestia && !o.is_some_and(|t| self.mem(t).bestia) { continue; }
            if let Some(t) = o { let d = self.dist(i, t); if (a.cac == 1 && d > 1) || (a.cac == 2 && d < 2) || (a.cac == 0 && a.cerca > 0 && matches!(ev, Ev::ReciboCritico | Ev::CaeAliado) && d > a.cerca) { continue; } }
            let now = self.live[self.who(i)].turns * 100 + self.c.round;
            let e = self.note(i).fired.entry(n).or_default();
            if a.una && e.0 > 0 && a.cada == 0 { continue; }
            if a.turno && e.1 == now + 1 { continue; }
            e.0 += 1; e.1 = now + 1;
            let times_ = e.0;
            if ev == Ev::VidaBaja { let f = self.f(i); if f.hp * 100 >= f.hp_max * a.n || times_ > 1 { if times_ == 1 { self.note(i).fired.remove(&n); } continue; } }
            if a.cada > 0 && times_ % a.cada != 0 { continue; }
            if !a.cura.is_empty() { let x = self.throw(i, &a.cura); let f = &mut self.c.fighters[i]; if f.active() { let y = x.min(f.hp_max - f.hp).max(0); f.hp += y; if y > 0 { let m = format!("{} recupera {y}.", f.name); self.c.say(m); let w = self.who(i); self.out[w].healed += y; } } }
            if !a.cura_grupo.is_empty() { for x in self.allies(i) { if x != i && (a.cerca == 0 || self.dist(i, x) <= a.cerca) { let y = self.throw(i, &a.cura_grupo); let f = &mut self.c.fighters[x]; let y = y.min(f.hp_max - f.hp).max(0); f.hp += y; let w = self.who(i); self.out[w].healed += y; } } }
            if a.vida > 0 { let had = *self.note(i).given.entry(n).or_default(); let x = if a.tope > 0 { a.vida.min(a.tope - had) } else { a.vida }; if x > 0 { *self.note(i).given.entry(n).or_default() += x; self.c.fighters[i].hp += x; } }
            for e in &a.a_mi { self.put(i, i, e); }
            for x in if a.a_grupo.is_empty() { vec![] } else { self.allies(i) } { if x != i && (a.cerca == 0 || self.dist(i, x) <= a.cerca) { for e in &a.a_grupo { self.put(i, x, e); } } }
            if a.enfria > 0 { let w = self.who(i); let m = self.m; for (k, v) in self.live[w].ready.iter_mut() { if *v < 900 && (a.enfria_de.is_empty() || m[w].habilidades[*k].clase == a.enfria_de) { *v -= a.enfria; } } self.live[w].ready.retain(|_, v| *v > 0); }
            if a.quita { let l = &mut self.c.fighters[i].effects; if let Some(k) = l.iter().position(|e| harmful(e) && e.turnos < 900) { let e = l.remove(k); let m = format!("{} se libra de «{}».", self.f(i).name, e.nombre); self.c.say(m); } else if a.una { self.note(i).fired.remove(&n); } }
            if a.esconde > 0 && !self.hidden(i) && !self.watched(i) { let roll = self.c.rng.die(20) + self.wit(i); self.hide(i, roll, a.esconde, false); }
            if !a.dano_area.is_empty() { for t in self.seen(i) { if self.dist(i, t) <= a.cerca.max(1) { let x = self.throw(i, &a.dano_area); self.wound(i, t, x, "respuesta"); } } }
            self.note(i).steps += a.anda;
            if a.a_todos > 0 { for t in self.seen(i) { if self.dist(i, t) <= a.a_todos { for e in &a.a_el { self.put(i, t, e); } } } }
            if ev == Ev::Curo { if let Some(t) = o { for e in &a.a_el { self.put(i, t, e); } } }
            if let Some(t) = o.filter(|t| self.f(*t).side != self.f(i).side && self.f(*t).active()) {
                if !a.dano.is_empty() { let x = self.throw(i, &a.dano); self.wound(i, t, x, "respuesta"); }
                if a.a_todos == 0 { for e in &a.a_el { self.put(i, t, e); } }
                if a.empuja > 0 && self.f(t).active() { self.shove(i, t, a.empuja); }
            }
        }
    }
    pub(super) fn shove(&mut self, i: usize, t: usize, m: i64) {
        if self.traits(t).inmune_a.iter().any(|x| x == "empuje") { return; }
        let dir = (self.f(t).pos - self.f(i).pos).signum(); let dir = if dir == 0 { if self.f(i).side == "A" { 1 } else { -1 } } else { dir };
        let lim = self.k.limit; self.c.fighters[t].pos = (self.f(t).pos + dir * m).clamp(-lim, lim);
    }

    /* ---------- Comportamiento ---------- */
    /// Cuánto le importa su propia vida frente al daño que hace.
    pub(super) fn care(&self, i: usize) -> f64 { match self.trato(i).estilo.as_str() { "agresivo" => 0.6, "prudente" => 1.6, "apoyo" => 1.3, _ => 1.0 } }
    /// 0: nunca esquiva; 1: cuando deja menos daño; 2: siempre que puede. Una criatura no lo hace por defecto.
    pub(super) fn dodges(&self, i: usize) -> u8 { match self.trato(i).esquiva.as_str() { "nunca" => 0, "convenga" => 1, "siempre" => 2, _ => u8::from(!self.mem(i).bestia) } }
    pub(super) fn gambles(&self, i: usize) -> u8 {
        let free = self.traits(i).sacrificio_libre;
        match self.trato(i).sacrificio.as_str() { "nunca" => 0, "convenga" => 1, "siempre" => 2, _ => u8::from(!self.mem(i).bestia || free) }
    }
    /// Deja solo a quien el autor quiere que ataque primero, si está a tiro.
    pub(super) fn prefer(&self, i: usize, l: &mut Vec<usize>) {
        if l.len() < 2 { return; }
        let goal = &self.trato(i).objetivo;
        if goal.is_empty() { return; }
        let pick = match goal.as_str() {
            "debil" => l.iter().copied().min_by_key(|t| self.f(*t).hp + self.f(*t).armor),
            "fuerte" => l.iter().copied().max_by(|a, b| self.weight(*a).total_cmp(&self.weight(*b))),
            "cerca" => l.iter().copied().min_by_key(|t| self.dist(i, *t)),
            "venganza" => self.memo(i).by.and_then(|w| l.iter().copied().find(|t| self.who(*t) == w)),
            "azar" => Some(l[self.memo(i).luck % l.len()]),
            g => { let g = g.trim_start_matches('='); let same: Vec<usize> = l.iter().copied().filter(|t| self.mem(*t).grupo == g).collect(); if !same.is_empty() { *l = same; } return; }
        };
        if let Some(t) = pick { *l = vec![t]; }
    }
    fn weight(&self, t: usize) -> f64 { self.threat.get(t).copied().unwrap_or(0.0) }
    /// Cuánto atrae los golpes: rasgos y marcas que dan prioridad.
    pub(super) fn draw(&self, i: usize, t: usize) -> f64 {
        if self.traits(i).sin_prioridad { return 1.0; }
        let tr = self.traits(t);
        let k = tr.prioridad + if self.mem(i).bestia { tr.prioridad_bestias } else { 0 } + if tr.llama > 0 && self.f(t).hp * 100 > self.f(t).hp_max * tr.llama { 1 } else { 0 } + self.f(t).effects.iter().map(|e| e.prioridad).sum::<i64>();
        (1.0 + 0.6 * k as f64).max(0.3)
    }
    /// ¿Deja su plan usar ahora esta habilidad?
    pub(super) fn timely(&self, i: usize, s: &Skill) -> bool {
        let low = |t: usize, p: i64| self.f(t).hp * 100 < self.f(t).hp_max * p;
        match s.cuando.as_str() {
            "oculto" => self.hidden(i), "fuera" => !self.hidden(i), "apuro" => self.allies(i).iter().any(|t| low(*t, 50)), "propio" => low(i, 50),
            "rematar" => self.foes(i).iter().any(|t| low(*t, 50)), "nunca" => false, "sangra" => self.foes(i).iter().any(|t| self.f(*t).effects.iter().any(|e| is_a(e, "sangrado"))), _ => true,
        }
    }

    /* ---------- Tiradas y recargas ---------- */
    pub(super) fn knack(&self, i: usize) -> i64 { self.traits(i).desafio }
    pub(super) fn test(&mut self, i: usize, stat: &str, dc: i64) -> bool { let (st, k) = (self.f(i).stat(stat), self.knack(i)); challenge(st, dc - k, 0, self.r, &mut self.c.rng)["success"] == true }
    pub(super) fn chance(&self, i: usize, stat: &str, dc: i64) -> f64 { odds((dc - self.knack(i) - self.f(i).stat(stat) / 10) as f64, 0) }
    /// Recarga de una acción común. Lo que la acorta no puede quitar más de 2 turnos, o 1 si ya era corta.
    pub(super) fn cd(&self, i: usize, what: &str, base: i64) -> i64 { let b = int(self.r, &format!("/combate/cd/{what}"), base); let m = self.traits(i).recargas.get(what).copied().unwrap_or(0); (b + m.max(if b <= 2 { -1 } else { -2 })).max(0) }
    pub(super) fn wait(&mut self, i: usize, what: &str, base: i64) { let n = self.cd(i, what, base); if n > 0 { self.c.fighters[i].cds.insert(what.into(), n + 1); } }

    /* ---------- Moverse ---------- */
    pub(super) fn stride(&self, i: usize) -> i64 { (1 + self.traits(i).paso + if self.live[self.who(i)].turns <= 1 { self.traits(i).arranque } else { 0 } + self.memo(i).steps - self.f(i).effects.iter().map(|e| e.lento).max().unwrap_or(0)).max(0) }
    /// Se mueve si nadie se lo impide, y los demás responden. `strong`: con Acercar o Alejar y no andando.
    pub(super) fn go(&mut self, i: usize, away: bool, m: i64, strong: bool) -> Res<()> {
        if let Some(k) = self.f(i).effects.iter().position(|e| e.traba) {
            self.c.fighters[i].effects.remove(k); let n = self.f(i).name.clone(); self.c.say(format!("{n} intenta moverse, pero lo tenían previsto y no puede.")); return Ok(());
        }
        if m > 0 && self.foes(i).iter().any(|t| self.traits(*t).madriguera) && self.c.rng.die(2) == 1 { let n = self.f(i).name.clone(); self.c.say(format!("{n} se enreda en la madriguera y no avanza.")); return Ok(()); }
        let close: Vec<usize> = if away { self.foes(i).into_iter().filter(|t| self.dist(i, *t) <= 1).collect() } else { vec![] };
        let from = self.f(i).pos;
        if m <= 0 || self.c.step(i, away, m, self.r).is_err() { return Ok(()); }
        let gone = (self.f(i).pos - from).abs();
        self.note(i).moved += gone; if !strong { self.note(i).steps = 0; }
        if away && strong { if let Some(t) = self.foes(i).into_iter().min_by_key(|t| self.dist(i, *t)) { self.fire(i, Ev::Alejo, Some(t)); } }
        // Nadie responde al paso de quien no ve.
        if self.hidden(i) { return Ok(()); }
        for t in self.foes(i) {
            if !self.f(i).active() { return Ok(()); }
            if strong { if let Some(k) = self.guard_with(t, i, "zancadilla") { self.spend(t, k); self.c.fighters[t].used_defense = true; self.put(t, i, &Effect { nombre: "Paso en falso".into(), turnos: 2, sin_regular: true, ..Default::default() }); } }
            let (n, _, die) = self.memo(t).arrows;
            if n > 0 {
                self.note(t).arrows.0 -= 1;
                let (a, d) = (self.c.rng.die(die as i64), { let x = self.f(i).faces("Constitución"); self.c.rng.die(x) });
                let name = self.f(i).name.clone();
                if a > d { self.wound(t, i, a - d, "flecha suspendida"); self.put(t, i, &STUNNED); } else { self.c.say(format!("{name} se cubre de una flecha suspendida.")); }
            }
        }
        for t in close { if self.f(i).active() && self.f(t).active() && self.trick(t, "sin escape") { self.strike_back(t, i)?; } }
        Ok(())
    }
    /// Un ataque normal en el acto contra `t`, si le llega.
    pub(super) fn strike_back(&mut self, i: usize, t: usize) -> Res<()> {
        let (stat, extra, kind) = self.best_strike(i);
        let was = self.f(i).used_regular;
        self.hit(i, t, &stat, &extra, &kind, Attack::default(), false)?;
        self.c.fighters[i].used_regular = was;
        Ok(())
    }
    /// Habilidad defensiva de ese tipo que `x` puede usar ahora contra `i`.
    pub(super) fn guard_with(&self, x: usize, i: usize, what: &str) -> Option<usize> {
        if self.f(x).used_defense || self.f(x).lose_turn || !self.f(x).active() { return None; }
        self.mem(x).habilidades.iter().enumerate().find(|(k, s)| s.hueco == "defensiva" && s.defensa == what && self.can(x, *k) && self.beats(x, i, &s.mayor)).map(|(k, _)| k)
    }
    /// Huir: hay que estar a 2 metros o más y superar la dificultad de esa distancia.
    pub(super) fn flee(&mut self, i: usize) -> Res<bool> {
        let lock = self.f(i).blocked(|e| e.sin_escapar || e.sin_alejar).is_some() || self.foes(i).iter().any(|t| self.traits(*t).rastrea);
        if lock || self.f(i).cds.contains_key("escapar") { return Ok(false); }
        let gap = |b: &Self| b.foes(i).iter().map(|t| b.dist(i, *t)).min().unwrap_or(9) + b.traits(i).escapa;
        let n = self.f(i).name.clone();
        if gap(self) < 2 && !self.f(i).used_minor && self.f(i).blocked(|e| e.sin_menor).is_none() { self.c.fighters[i].used_minor = true; let m = self.stride(i); self.go(i, true, m, false)?; }
        if !self.f(i).active() { return Ok(true); }
        let far = gap(self);
        if far < 2 {
            if self.f(i).cds.contains_key("alejar") { return Ok(false); }
            let m = self.c.rng.die(2) * self.traits(i).aleja.max(1) * self.traits(i).mueve.max(1); self.wait(i, "alejar", 3); self.go(i, true, m, true)?;
            return Ok(true);
        }
        let dc = if self.traits(i).escapa_facil > 0 && far >= self.traits(i).escapa_facil { 10 } else { int(self.r, &format!("/combate/escapar/{}", far.min(5)), 10) };
        self.wait(i, "escapar", 3);
        let stat = "Destreza";
        if self.test(i, stat, dc) { self.c.say(format!("{n} escapa del combate.")); self.c.fighters[i].out = true; self.note(i).fled = true; } else { self.c.say(format!("{n} intenta escapar y no lo consigue.")); }
        Ok(true)
    }

    /* ---------- Escaramuzas ---------- */
    pub(super) fn knows(&self, i: usize, name: &str) -> bool { let l = &self.traits(i).escaramuzas; !l.is_empty() && self.memo(i).trick != self.c.round && self.f(i).active() && l.iter().any(|x| x == name) }
    /// Usa una escaramuza, una por ronda como mucho.
    pub(super) fn trick(&mut self, i: usize, name: &str) -> bool {
        if !self.knows(i, name) || self.f(i).lose_turn { return false; }
        // Contestar con un golpe exige poder darlo.
        if matches!(name, "sin escape" | "rapina letal") && self.f(i).blocked(stunned).is_some() { return false; }
        let r = self.c.round; self.note(i).trick = r;
        let w = self.who(i); let show = title(name);
        *self.out[w].used.entry(show.into()).or_default() += 1;
        let m = format!("{} responde con la escaramuza {show}.", self.f(i).name); self.c.say(m);
        true
    }
    /// Al empezar el turno: liberarse de un aturdimiento físico.
    pub(super) fn wriggle(&mut self, i: usize) {
        if !self.f(i).effects.iter().any(|e| stunned(e) && !e.magico) { self.note(i).tried = false; return; }
        if self.memo(i).tried || !self.trick(i, "rata escurridiza") { return; }
        self.note(i).tried = true;
        if self.test(i, "Inteligencia", 15) { let f = &mut self.c.fighters[i]; f.effects.retain(|e| !stunned(e) || e.magico); let m = format!("{} se suelta.", f.name); self.c.say(m); }
    }
    /// Al acabar el turno: alargar un sangrado.
    pub(super) fn salt(&mut self, i: usize) {
        let Some(t) = self.seen(i).into_iter().filter(|t| self.f(*t).effects.iter().any(|e| is_a(e, "sangrado") && e.turnos < 900)).max_by_key(|t| self.f(*t).hp) else { return };
        if self.trick(i, "dedo en la llaga") && self.test(i, "Inteligencia", 10) { for e in &mut self.c.fighters[t].effects { if e.nombre == "Sangrando" { e.turnos += 1; } } let m = format!("{} sangrará un turno más.", self.f(t).name); self.c.say(m); }
    }
}
pub(super) static STUNNED: std::sync::LazyLock<Effect> = std::sync::LazyLock::new(|| Effect { nombre: "Aturdido".into(), turnos: 1, sin_atacar: true, ..Default::default() });
fn title(name: &str) -> &str { match name { "sin escape" => "Sin Escape", "factor sorpresa" => "Factor Sorpresa", "dedo en la llaga" => "Dedo en la Llaga", "expropiacion" => "Expropiación", "rapina letal" => "Rapiña Letal", "entre el polvo" => "Entre el Polvo", "abrelatas" => "Abrelatas", "rata escurridiza" => "Rata Escurridiza", "a plena vista" => "A Plena Vista", x => x } }
