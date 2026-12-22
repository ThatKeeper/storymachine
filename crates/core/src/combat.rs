//! Combate por distancias de Arkenadia. Las cifras salen de las reglas editables.
//! El narrador puede forzar cualquier acción o corregir cualquier valor.
use crate::{dice::{challenge, roll, Rng}, docs::STATS, err, Res};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Effect {
    pub nombre: String, pub turnos: i64, pub vida_pct: i64, pub stat_pct: i64, pub stat: Option<String>, pub defensa_pct: i64,
    pub sin_regular: bool, pub sin_menor: bool, pub sin_atacar: bool, pub sin_alejar: bool, pub sin_consumir: bool, pub sin_escapar: bool, pub ciego: bool,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Fighter {
    pub id: String, pub name: String, pub side: String, pub sheet_id: Option<String>,
    /// Base (las caras del dado) y bonos fijos de raza, clase, genética y otros, que se suman aparte.
    pub stats: BTreeMap<String, i64>, pub bonus: BTreeMap<String, i64>,
    pub hp: i64, pub hp_max: i64, pub pos: i64, pub initiative: i64, pub armor: i64,
    pub atk_extra: String, pub def_extra: String, pub absolute_stat: String,
    /// Dados del equipo por estadística, armas que lleva y daño que resta su armadura.
    pub dice: BTreeMap<String, String>, pub weapons: Vec<Value>, pub reduce: i64,
    /// Criatura del bestiario o portador de una maldición (daños Anómalo y Sagrado).
    pub anomalous: bool,
    pub used_regular: bool, pub used_minor: bool, pub used_defense: bool,
    pub absolute: bool, pub lose_turn: bool, pub downed: Option<i64>, pub healed: i64, pub out: bool,
    pub cds: BTreeMap<String, i64>, pub effects: Vec<Effect>, pub immune: BTreeMap<String, i64>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Combat { pub round: i64, pub turn: usize, pub started: bool, pub seed: String, pub rng: Rng, pub fighters: Vec<Fighter>, pub log: Vec<String> }

impl Fighter {
    /// Reducciones de un estado. No se suman entre sí: cuenta solo la mayor.
    fn cut(&self, s: &str, v: i64) -> i64 {
        let cut = self.effects.iter().filter(|e| e.stat.as_deref().is_none_or(|x| x == s)).map(|e| e.stat_pct).max().unwrap_or(0);
        v * (100 - cut) / 100
    }
    /// Caras del dado de una estadística: solo su base.
    pub fn faces(&self, s: &str) -> i64 { self.cut(s, self.stats.get(s).copied().unwrap_or(1)).max(1) }
    /// Bono fijo que acompaña a ese dado.
    pub fn fixed(&self, s: &str) -> i64 { self.cut(s, self.bonus.get(s).copied().unwrap_or(0)) }
    /// Valor completo, para los modificadores de desafío e iniciativa.
    pub fn stat(&self, s: &str) -> i64 { (self.faces(s) + self.fixed(s)).max(1) }
    fn both(&self, s: &str) -> Option<(i64, i64)> { Some((self.faces(s), self.fixed(s))) }
    fn blocked(&self, f: fn(&Effect) -> bool) -> Option<&str> { self.effects.iter().find(|e| f(e)).map(|e| e.nombre.as_str()) }
    pub fn active(&self) -> bool { !self.out && self.downed.is_none() }
}

fn int(v: &Value, p: &str, d: i64) -> i64 { v.pointer(p).and_then(Value::as_i64).unwrap_or(d) }
fn round_half(n: i64, pct: i64) -> i64 { (n * pct + 50).div_euclid(100) }
fn s<'a>(a: &'a Value, k: &str) -> &'a str { a[k].as_str().unwrap_or("") }

pub struct Attack<'a> { pub stat: &'a str, pub kind: &'a str, pub extra: &'a str, pub mode: &'a str, pub reaction: &'a str, pub weak_stat: Option<&'a str>, pub force: bool }

impl Combat {
    pub fn new(seed: u64) -> Self { Combat { round: 0, turn: 0, started: false, seed: seed.to_string(), rng: Rng(seed), fighters: vec![], log: vec![] } }
    fn say(&mut self, t: String) { self.log.push(t); }
    fn idx(&self, id: &str) -> Res<usize> { self.fighters.iter().position(|f| f.id == id).ok_or_else(|| "Ese combatiente no está en el encuentro.".into()) }

    pub fn add(&mut self, mut f: Fighter) -> Res<()> {
        if f.name.trim().is_empty() { return err("El combatiente necesita un nombre."); }
        for st in STATS { if f.stats.get(st).copied().unwrap_or(0) < 1 { return err(format!("{st} debe ser 1 o más.")); } }
        if f.hp_max < 1 { return err("La vida máxima debe ser 1 o más."); }
        for e in [&f.atk_extra, &f.def_extra].into_iter().chain(f.dice.values()) { if !e.trim().is_empty() { roll(e, &|x| f.both(x), &mut Rng(1))?; } }
        if f.id.is_empty() { f.id = crate::store::new_id(); }
        if f.absolute_stat.is_empty() { f.absolute_stat = "Fuerza".into(); }
        if self.started { f.initiative = self.initiative(&f); }
        self.say(format!("{} entra en el encuentro.", f.name));
        self.fighters.push(f);
        Ok(())
    }
    fn initiative(&mut self, f: &Fighter) -> i64 { self.rng.die(20) + f.stat("Destreza") / 10 }

    pub fn start(&mut self) -> Res<()> {
        if self.started { return err("El combate ya empezó."); }
        if self.fighters.len() < 2 { return err("Añade al menos dos combatientes."); }
        // Los empates se repiten hasta que alguien quede por encima.
        let mut keyed: Vec<(Vec<i64>, Fighter)> = vec![];
        for mut f in std::mem::take(&mut self.fighters) {
            let i = self.initiative(&f);
            f.initiative = i;
            let mut k = vec![i];
            while keyed.iter().any(|(o, _)| *o == k) { k.push(self.rng.die(20)); }
            keyed.push((k, f));
        }
        keyed.sort_by(|a, b| b.0.cmp(&a.0));
        self.fighters = keyed.into_iter().map(|x| x.1).collect();
        self.started = true; self.round = 1; self.turn = 0;
        let order = self.fighters.iter().map(|f| format!("{} ({})", f.name, f.initiative)).collect::<Vec<_>>().join(", ");
        self.say(format!("Empieza el combate. Iniciativa: {order}."));
        Ok(())
    }

    fn enemy(&self, i: usize) -> Option<usize> {
        let me = &self.fighters[i];
        (0..self.fighters.len()).filter(|j| self.fighters[*j].active() && self.fighters[*j].side != me.side).min_by_key(|j| (self.fighters[*j].pos - me.pos).abs())
    }

    /// Ejecuta una acción del combatiente en turno (o de quien se indique si se fuerza).
    pub fn act(&mut self, a: &Value, r: &Value) -> Res<()> {
        if !self.started { return err("Primero empieza el combate."); }
        let force = a["force"].as_bool().unwrap_or(false);
        let i = match a["actor"].as_str() { Some(x) => self.idx(x)?, None => self.turn };
        if i != self.turn && !force { return err(format!("Es el turno de {}.", self.fighters[self.turn].name)); }
        if !self.fighters[i].active() { return err("Ese combatiente no puede actuar."); }
        let kind = s(a, "action");
        let slot = match kind { "atacar" | "sacrificio" | "defensa_absoluta" | "acercar" | "alejar" | "escapar" => 1, "caminar" | "consumir" => 2, "terminar" => 0, _ => return err("Acción desconocida.") };
        if !force {
            let f = &self.fighters[i];
            if slot == 1 && f.used_regular { return err("Ya usó su acción regular este turno."); }
            if slot == 2 && f.used_minor { return err("Ya usó su acción menor este turno."); }
            let why = if slot == 1 { f.blocked(|e| e.sin_regular) } else if slot == 2 { f.blocked(|e| e.sin_menor) } else { None }
                .or(if matches!(kind, "atacar" | "sacrificio") { f.blocked(|e| e.sin_atacar) } else { None })
                .or(if kind == "alejar" || (kind == "caminar" && s(a, "dir") == "alejar") { f.blocked(|e| e.sin_alejar) } else { None })
                .or(if kind == "consumir" { f.blocked(|e| e.sin_consumir) } else { None })
                .or(if kind == "escapar" { f.blocked(|e| e.sin_escapar) } else { None });
            if let Some(w) = why { return err(format!("No puede hacerlo: está {}.", w.to_lowercase())); }
            if let Some(c) = f.cds.get(kind).filter(|c| **c > 0) { return err(format!("Aún en recarga: {c} turno(s).")); }
        }
        match kind {
            "terminar" => return self.end_turn(r),
            "atacar" | "sacrificio" => {
                let t = self.idx(s(a, "target"))?;
                let mode = if kind == "sacrificio" { "sacrificio" } else if s(a, "mode").is_empty() { "normal" } else { s(a, "mode") };
                self.attack(i, t, &Attack { stat: s(a, "stat"), kind: s(a, "damage"), extra: s(a, "extra"), mode, reaction: s(a, "reaction"), weak_stat: a["weak_stat"].as_str().filter(|x| !x.is_empty()), force }, r)?;
            }
            "defensa_absoluta" => { self.fighters[i].absolute = true; let n = self.fighters[i].name.clone(); self.say(format!("{n} se centra en defender: sumará {} a su próxima defensa.", self.fighters[i].absolute_stat)); }
            "acercar" | "alejar" | "caminar" => {
                let away = kind == "alejar" || (kind == "caminar" && s(a, "dir") == "alejar");
                let m = if kind == "caminar" { 1 } else { self.rng.die(2) };
                self.step(i, away, m, r)?;
            }
            "consumir" => {
                let h = a["amount"].as_i64().unwrap_or(0);
                if h < 0 { return err("La curación no puede ser negativa."); }
                let what = if s(a, "item").is_empty() { "un objeto" } else { s(a, "item") };
                let n = self.fighters[i].name.clone();
                self.say(format!("{n} usa {what}."));
                self.heal(i, h, false, r);
            }
            "escapar" => {
                let Some(e) = self.enemy(i) else { return err("No hay enemigos de los que escapar.") };
                let d = (self.fighters[e].pos - self.fighters[i].pos).abs();
                let Some(dc) = r.pointer(&format!("/combate/escapar/{}", d.min(5))).and_then(Value::as_i64) else { return err(format!("A {d} m del enemigo no es posible escapar.")) };
                let st = if a["indoors"].as_bool().unwrap_or(false) { "Inteligencia" } else { "Destreza" };
                let v = self.fighters[i].stat(st);
                let c = challenge(v, dc, 0, r, &mut self.rng);
                let ok = c["success"] == true;
                self.fighters[i].out = ok;
                let n = self.fighters[i].name.clone();
                self.say(format!("{n} intenta escapar: {} contra {dc}. {}", c["total"], if ok { "Lo consigue." } else { "Falla." }));
            }
            _ => unreachable!(),
        }
        let f = &mut self.fighters[i];
        if slot == 1 { f.used_regular = true } else { f.used_minor = true }
        // +1: la recarga cuenta turnos completos, sin gastar el actual.
        let cd = int(r, &format!("/combate/cd/{kind}"), 0);
        if cd > 0 { f.cds.insert(kind.into(), cd + 1); }
        Ok(())
    }

    fn step(&mut self, i: usize, away: bool, m: i64, r: &Value) -> Res<()> {
        let Some(e) = self.enemy(i) else { return err("No hay un enemigo de referencia para moverse.") };
        let lim = int(r, "/combate/limite_metros", 5);
        let (me, en) = (self.fighters[i].pos, self.fighters[e].pos);
        let toward = (en - me).signum();
        let new = if away {
            let dir = if toward != 0 { -toward } else if self.fighters[i].side == "A" { -1 } else { 1 };
            (me + dir * m).clamp(-lim, lim)
        } else { me + toward * m.min((en - me).abs()) };
        if new == me { return err(if away { "Ya está en el límite del campo." } else { "Ya está junto a su enemigo más cercano." }); }
        self.fighters[i].pos = new;
        let (n, en_n) = (self.fighters[i].name.clone(), self.fighters[e].name.clone());
        self.say(format!("{n} se {} {} m. Queda a {} m de {en_n}.", if away { "aleja" } else { "acerca" }, (new - me).abs(), (en - new).abs()));
        Ok(())
    }

    /// Resuelve un ataque completo. Devuelve el daño aplicado.
    pub fn attack(&mut self, i: usize, t: usize, a: &Attack, r: &Value) -> Res<i64> {
        if i == t { return err("Elige otro objetivo."); }
        let (att, def) = (self.fighters[i].clone(), self.fighters[t].clone());
        if !def.active() && !a.force { return err("El objetivo ya no combate."); }
        if crate::docs::stat(a.stat) != Some(a.stat) { return err("Elige la estadística del ataque."); }
        if a.stat == "Constitución" && r.pointer("/combate/ataque_con_constitucion") != Some(&json!(true)) && !a.force { return err("No se puede atacar con Constitución."); }
        let kind = if a.kind.is_empty() { "Normal" } else { a.kind };
        let Some(ty) = r["tipos_de_dano"].get(kind) else { return err(format!("No existe el tipo de daño «{kind}».")) };
        let dist = (att.pos - def.pos).abs();
        if !a.force {
            let long = r.pointer("/combate/larga_distancia/stat").and_then(Value::as_str) == Some(a.stat) && dist >= int(r, "/combate/larga_distancia/desde", 5);
            let (lo, hi) = (int(r, &format!("/combate/rangos/{}/0", a.stat), 0), int(r, &format!("/combate/rangos/{}/1", a.stat), 1));
            if !long && !(lo..=hi).contains(&dist) { return err(format!("Está a {dist} m y un ataque de {} alcanza de {lo} a {hi} m.", a.stat)); }
            if dist < int(ty, "/distancia_minima", 0) { return err(format!("El daño {kind} exige estar al menos a {} m.", int(ty, "/distancia_minima", 0))); }
            if ty["solo_anomalo"] == true && !def.anomalous { return err(format!("El daño {kind} solo funciona contra criaturas del bestiario o con maldición.")); }
            if a.reaction == "esquivar" {
                if a.mode == "sigilo" { return err("Un ataque desde sigilo no se puede esquivar."); }
                if def.used_defense { return err(format!("{} ya usó su acción defensiva.", def.name)); }
                if def.cds.get("esquivar").is_some_and(|c| *c > 0) { return err(format!("{} aún no puede volver a esquivar.", def.name)); }
            }
            if long {
                if att.used_minor { return err("La larga distancia también gasta la acción menor."); }
                self.fighters[i].used_minor = true;
                let dc = int(r, "/combate/larga_distancia/dificultad", 15) + dist - int(r, "/combate/larga_distancia/desde", 5);
                let c = challenge(att.stat(a.stat), dc, -1, r, &mut self.rng);
                if c["success"] != true { self.say(format!("{} apunta a {dist} m y falla el disparo ({} contra {dc}).", att.name, c["total"])); return Ok(0); }
            }
        }
        // Ataque
        let faces = att.faces(a.stat);
        let nat = self.rng.die(faces);
        let look = |x: &str| att.both(x);
        let mut total = nat + att.fixed(a.stat);
        for e in [a.extra, att.atk_extra.as_str(), att.dice.get(a.stat).map_or("", String::as_str)] { if !e.trim().is_empty() { total += roll(e, &look, &mut self.rng)?["total"].as_i64().unwrap(); } }
        let mut line = format!("{} ataca a {} con {} ({kind}): {nat}{}", att.name, def.name, a.stat, if total != nat { format!(", {total} con bonos") } else { String::new() });
        total = total.max(0);
        if nat == 1 && faces > 1 {
            if a.stat == "Arcano" { self.say(format!("{line}. Fallo crítico: el hechizo no sale y gasta su carga.")); return Ok(0); }
            self.fighters[i].lose_turn = true;
            line += ". Fallo crítico: perderá su próximo turno";
        }
        if att.effects.iter().any(|e| e.ciego) && self.rng.die(10) == 1 { self.say(format!("{line}. Está cegado y el ataque no llega.")); return Ok(0); }
        let crit = ty["sin_critico"] != true && nat as f64 > faces as f64 * r.pointer("/combate/critico_fraccion").and_then(Value::as_f64).unwrap_or(0.75);
        // Defensa
        let mut sacrifice = a.mode == "sacrificio" || a.mode == "sigilo";
        let mut pct = 100;
        let mut defense = 0;
        if a.reaction == "esquivar" {
            let c = challenge(def.stat("Destreza"), 15, 0, r, &mut self.rng);
            let (v, n) = (c["total"].as_i64().unwrap(), c["natural"].as_i64().unwrap());
            let v = if n == 1 { 1 } else { v.max(2) };
            pct = r["combate"]["esquive"].as_array().and_then(|x| x.iter().find(|b| v <= int(b, "/hasta", 99))).map(|b| int(b, "/dano_pct", 100)).unwrap_or(100);
            if sacrifice && pct > 0 && pct < 100 { pct = 100; }
            sacrifice = true;
            line += &format!(". {} intenta esquivar: {v}", def.name);
            self.fighters[t].used_defense = true;
            let cd = int(r, "/combate/cd/esquivar", 1);
            self.fighters[t].cds.insert("esquivar".into(), cd + 1);
        } else if !sacrifice && ty["ignora_defensa"] != true && a.reaction != "ninguna" {
            let cf = def.faces("Constitución");
            let d = self.rng.die(cf);
            if d == 1 && cf > 1 {
                sacrifice = true;
                self.fighters[t].lose_turn = true;
                line += &format!(". {} saca 1 al defender: recibe todo y perderá su próximo turno", def.name);
            } else {
                defense = d - round_half(d, int(ty, "/ignora_const_pct", 0)) + if ty["ignora_fijos"] == true { 0 } else { def.fixed("Constitución") };
                if !def.def_extra.trim().is_empty() {
                    let x = roll(&def.def_extra, &|x| def.both(x), &mut self.rng)?;
                    for p in x["parts"].as_array().unwrap() {
                        let fixed = p["dice"].as_array().unwrap().is_empty();
                        if (fixed && ty["ignora_fijos"] == true) || (!fixed && ty["ignora_dados_extra"] == true) { continue; }
                        defense += p["value"].as_i64().unwrap();
                    }
                }
                if d == cf || def.absolute { let k = if def.absolute { def.absolute_stat.as_str() } else { "Fuerza" }; defense += self.rng.die(def.faces(k)) + def.fixed(k); }
                let cut = def.effects.iter().map(|e| e.defensa_pct).max().unwrap_or(0);
                defense = round_half(defense, 100 - cut).max(0);
                line += &format!(". {} defiende {defense}", def.name);
            }
            self.fighters[t].absolute = false;
        }
        let _ = sacrifice;
        let mut dmg = (total - defense).max(0);
        if crit && dmg > 0 { dmg = round_half(dmg, 100 + int(ty, "/critico_bono_pct", int(r, "/combate/critico_bono_pct", 25))); line += ". Crítico"; }
        if def.anomalous { dmg *= int(ty, "/multiplica_vs_anomalo", 1); }
        dmg = round_half(dmg, pct);
        if def.reduce > 0 && dmg > 0 { let cut = def.reduce.min(dmg); dmg -= cut; line += &format!(". Su equipo reduce {cut}"); }
        self.say(format!("{line}. {}", if dmg > 0 { format!("{dmg} de daño.") } else { "Sin daño.".into() }));
        if dmg > 0 {
            let shielded = self.fighters[t].armor > 0;
            self.damage(t, if shielded && kind == "Contundente" { round_half(dmg, 100 + int(r, "/combate/sobrearmadura_contundente_pct", 25)) } else { dmg }, r);
            self.effect(t, kind, &ty["efecto"], a.weak_stat, shielded)?;
            if crit { self.effect(t, kind, &ty["efecto_critico"], a.weak_stat, shielded)?; }
            if let Some(n) = ty["nota"].as_str() { self.say(format!("Nota: {n}")); }
        }
        Ok(dmg)
    }

    fn effect(&mut self, t: usize, kind: &str, e: &Value, weak: Option<&str>, shielded: bool) -> Res<()> {
        if e.is_null() || !self.fighters[t].active() || self.fighters[t].immune.get(kind).is_some_and(|x| *x > 0) { return Ok(()); }
        let mut ef: Effect = serde_json::from_value(e.clone())?;
        // La sobrearmadura solo deja pasar lo que bloquea acciones.
        if shielded && !(ef.sin_regular || ef.sin_menor || ef.sin_atacar) { return Ok(()); }
        if e["elige_stat"] == true { ef.stat = Some(weak.unwrap_or("Fuerza").into()); }
        let f = &mut self.fighters[t];
        f.effects.retain(|x| x.nombre != ef.nombre);
        let every = int(e, "/cada", 0);
        if every > 0 { f.immune.insert(kind.into(), every); }
        let txt = format!("{} queda {} durante {} turno(s).", f.name, ef.nombre.to_lowercase(), ef.turnos);
        f.effects.push(ef);
        self.say(txt);
        Ok(())
    }

    fn damage(&mut self, t: usize, d: i64, r: &Value) {
        let f = &mut self.fighters[t];
        if f.armor > 0 {
            f.armor -= d;
            let broken = f.armor <= 0;
            f.armor = f.armor.max(0);
            let m = if broken { format!("La sobrearmadura de {} se rompe y absorbe el resto.", f.name) } else { format!("La sobrearmadura de {} aguanta con {}.", f.name, f.armor) };
            self.say(m);
            return;
        }
        f.hp = (f.hp - d).max(0);
        if f.hp == 0 && f.downed.is_none() {
            f.downed = Some(int(r, "/combate/caido/turnos", 2));
            f.healed = 0;
            let m = format!("{} cae. Morirá si no recibe ayuda externa en {} turnos.", f.name, f.downed.unwrap());
            self.say(m);
        }
    }
    /// Cura; a un caído solo lo levanta una fuente externa que sume 1/3 de su vida máxima.
    fn heal(&mut self, i: usize, h: i64, external: bool, r: &Value) {
        if h <= 0 { return; }
        let f = &mut self.fighters[i];
        if f.downed.is_some() {
            if !external { return; }
            f.healed += h;
            let need = (f.hp_max as f64 / int(r, "/combate/caido/fraccion_cura", 3).max(1) as f64).ceil() as i64;
            if f.healed >= need { f.downed = None; f.hp = f.healed.min(f.hp_max); let m = format!("{} vuelve en sí con {} de vida.", f.name, f.hp); self.say(m); }
            else { let m = format!("{} recibe {h}; necesita {need} para levantarse.", f.name); self.say(m); }
            return;
        }
        f.hp = (f.hp + h).min(f.hp_max);
        let m = format!("{} recupera {h}. Vida: {}/{}.", f.name, f.hp, f.hp_max);
        self.say(m);
    }

    pub fn end_turn(&mut self, r: &Value) -> Res<()> {
        let f = &mut self.fighters[self.turn];
        for e in &mut f.effects { e.turnos -= 1; }
        f.effects.retain(|e| e.turnos > 0);
        for v in f.immune.values_mut() { *v -= 1; }
        f.immune.retain(|_, v| *v > 0);
        for _ in 0..self.fighters.len() * 4 {
            self.turn += 1;
            if self.turn >= self.fighters.len() { self.turn = 0; self.round += 1; self.say(format!("Ronda {}.", self.round)); }
            let i = self.turn;
            if self.fighters[i].out { continue; }
            if let Some(d) = self.fighters[i].downed {
                if d <= 1 { self.fighters[i].out = true; let n = self.fighters[i].name.clone(); self.say(format!("{n} muere.")); } else { self.fighters[i].downed = Some(d - 1); }
                continue;
            }
            let f = &mut self.fighters[i];
            f.used_regular = false; f.used_minor = false; f.used_defense = false;
            for v in f.cds.values_mut() { *v -= 1; }
            f.cds.retain(|_, v| *v > 0);
            let dots: Vec<(String, i64)> = f.effects.iter().filter(|e| e.vida_pct > 0).map(|e| (e.nombre.clone(), round_half(f.hp_max, e.vida_pct).max(1))).collect();
            for (n, d) in dots { let m = format!("{} pierde {d} de vida ({}).", self.fighters[i].name, n.to_lowercase()); self.say(m); self.damage(i, d, r); }
            if !self.fighters[i].active() { continue; }
            if self.fighters[i].lose_turn {
                self.fighters[i].lose_turn = false;
                let f = &mut self.fighters[i];
                for e in &mut f.effects { e.turnos -= 1; }
                f.effects.retain(|e| e.turnos > 0);
                for v in f.immune.values_mut() { *v -= 1; }
                f.immune.retain(|_, v| *v > 0);
                let m = format!("{} pierde este turno.", f.name); self.say(m);
                continue;
            }
            return Ok(());
        }
        err("No queda nadie que pueda actuar.")
    }

    /// Corrección manual del narrador; siempre queda en el registro.
    pub fn adjust(&mut self, a: &Value, r: &Value) -> Res<()> {
        let i = self.idx(s(a, "id"))?;
        let lim = int(r, "/combate/limite_metros", 5);
        let v = a["value"].as_i64().unwrap_or(0);
        let n = self.fighters[i].name.clone();
        match s(a, "field") {
            "damage" if v > 0 => { self.say(format!("El narrador aplica {v} de daño a {n}.")); self.damage(i, v, r) }
            "heal" if v > 0 => { self.say(format!("El narrador cura {v} a {n}.")); self.heal(i, v, true, r) }
            "armor" if v >= 0 => { self.fighters[i].armor = v; self.say(format!("{n} tiene {v} de sobrearmadura.")) }
            "pos" => { self.fighters[i].pos = v.clamp(-lim, lim); let p = self.fighters[i].pos; self.say(format!("El narrador coloca a {n} en {p:+} m.")) }
            "clear" => { let f = &mut self.fighters[i]; f.effects.clear(); f.lose_turn = false; self.say(format!("El narrador retira los estados de {n}.")) }
            "remove" => {
                if self.started && self.fighters.iter().filter(|f| f.active()).count() > 1 && i == self.turn { self.end_turn(r)?; }
                self.fighters.remove(i);
                if self.turn > i { self.turn -= 1 }
                if self.turn >= self.fighters.len() { self.turn = 0 }
                self.say(format!("{n} sale del encuentro."));
            }
            _ => return err("Valor no válido."),
        }
        Ok(())
    }
}

/// Laboratorio: repite un duelo muchas veces y resume lo que ocurre.
pub fn duel(a: &Fighter, b: &Fighter, kind: [&str; 2], stat: [&str; 2], runs: usize, seed: u64, r: &Value) -> Res<Value> {
    if !(1..=20000).contains(&runs) { return err("Entre 1 y 20.000 combates."); }
    let mut rng = Rng(seed);
    let (mut wins, mut none, mut rounds, mut attacks, mut dealt, mut lost) = ([0usize; 2], 0, vec![], 0usize, 0i64, 0usize);
    for _ in 0..runs {
        let mut c = Combat::new(rng.die(i64::MAX) as u64);
        c.add(Fighter { id: "a".into(), side: "A".into(), ..a.clone() })?;
        c.add(Fighter { id: "b".into(), side: "B".into(), ..b.clone() })?;
        c.start()?;
        let win = loop {
            if c.round > 300 { break None; }
            let i = c.turn;
            let k = if c.fighters[i].side == "A" { 0 } else { 1 };
            if c.fighters[i].blocked(|e| e.sin_atacar || e.sin_regular).is_none() {
                dealt += c.attack(i, 1 - i, &Attack { stat: stat[k], kind: kind[k], extra: "", mode: "normal", reaction: "", weak_stat: Some(stat[1 - k]), force: true }, r)?;
                attacks += 1;
            }
            if !c.fighters[1 - i].active() { break Some(k); }
            lost += c.fighters.iter().filter(|f| f.lose_turn).count();
            c.log.clear();
            c.end_turn(r)?;
            if !c.fighters[c.turn].active() { break Some(if c.fighters[c.turn].side == "A" { 1 } else { 0 }); }
            if let Some(d) = c.fighters.iter().find(|f| !f.active()) { break Some(if d.side == "A" { 1 } else { 0 }); }
        };
        match win { Some(k) => { wins[k] += 1; rounds.push(c.round) } None => none += 1 }
    }
    rounds.sort();
    let pct = |p: usize| rounds.get((rounds.len() * p / 100).min(rounds.len().saturating_sub(1))).copied().unwrap_or(0);
    let mut hist = BTreeMap::new();
    let w = (pct(98) / 14).max(1);
    for x in &rounds { *hist.entry((x / w * w).min(pct(98))).or_insert(0usize) += 1; }
    Ok(json!({"runs": runs, "seed": seed.to_string(), "wins_a": wins[0], "wins_b": wins[1], "unfinished": none, "rounds": {"p10": pct(10), "median": pct(50), "p90": pct(90)},
        "attacks_per_fight": attacks as f64 / runs as f64, "damage_per_attack": dealt as f64 / attacks.max(1) as f64, "lost_turns_per_fight": lost as f64 / runs as f64,
        "histogram": hist.into_iter().map(|(k, v)| json!([k, v])).collect::<Vec<_>>(), "bin": w}))
}
