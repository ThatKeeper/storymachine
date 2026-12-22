//! Dados deterministas: misma semilla y misma expresión, mismo resultado.
use crate::{err, Res};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Rng(pub u64);
impl Rng {
    pub fn from_entropy() -> Self { Self(uuid::Uuid::new_v4().as_u64_pair().0) }
    /// SplitMix64: pequeño, estable y sin dependencias que puedan cambiar los resultados guardados.
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E3779B97F4A7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58476D1CE4E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D049BB133111EB);
        z ^ (z >> 31)
    }
    /// Entero uniforme en 1..=n, sin sesgo de módulo.
    pub fn die(&mut self, n: i64) -> i64 {
        let n = n.max(1) as u64;
        let zone = u64::MAX - u64::MAX % n;
        loop { let v = self.next(); if v < zone { return (v % n) as i64 + 1; } }
    }
}

/// Evalúa expresiones como `2d6+1d5-3`, `1dFuerza`, `2d20kh1` o `1d20+Destreza`.
/// `stat` da (base, bono fijo): `1dFuerza` tira el dado de la base y le suma el bono; `Fuerza` a secas vale la suma.
pub fn roll(expr: &str, stat: &dyn Fn(&str) -> Option<(i64, i64)>, rng: &mut Rng) -> Res<Value> {
    let src: String = expr.chars().filter(|c| !c.is_whitespace()).collect();
    if src.is_empty() { return err("Escribe una tirada, por ejemplo 1d20+3."); }
    if src.len() > 200 { return err("La tirada es demasiado larga."); }
    let (mut terms, mut cur, mut sign) = (vec![], String::new(), 1);
    for (i, c) in src.chars().enumerate() {
        if c == '+' || c == '-' {
            if cur.is_empty() && i > 0 { return err(format!("Falta un valor en «{expr}».")); }
            if !cur.is_empty() { terms.push((sign, std::mem::take(&mut cur))); }
            sign = if c == '-' { -1 } else { 1 };
        } else { cur.push(c) }
    }
    if cur.is_empty() { return err(format!("Falta un valor al final de «{expr}».")); }
    terms.push((sign, cur));
    let bad = |t: &str| format!("No entiendo «{t}». Usa algo como 2d6, 1dFuerza o un número.");
    let value = |s: &str| s.parse::<i64>().ok().filter(|v| *v <= 1_000_000).map(|v| (v, 0)).or_else(|| crate::docs::stat(s).and_then(stat));
    let (mut total, mut parts) = (0i64, vec![]);
    for (sg, t) in terms {
        if let Some((base, bonus)) = value(&t) { let v = base + bonus; total += sg * v; parts.push(json!({"text": t, "value": sg * v, "dice": []})); continue; }
        let digits = t.chars().take_while(|c| c.is_ascii_digit()).count();
        let rest = t[digits..].strip_prefix(['d', 'D']).ok_or_else(|| bad(&t))?;
        let n: i64 = if digits == 0 { 1 } else { t[..digits].parse().map_err(|_| bad(&t))? };
        let (faces, keep) = match rest.find("kh").or(rest.find("kl")).filter(|p| *p > 0) {
            Some(p) => (&rest[..p], Some((&rest[p..p + 2] == "kh", rest[p + 2..].parse::<usize>().map_err(|_| bad(&t))?))),
            None => (rest, None),
        };
        let (f, bonus) = value(faces).ok_or_else(|| bad(&t))?;
        if !(1..=100).contains(&n) || f < 1 { return err("Entre 1 y 100 dados, de al menos 1 cara."); }
        let dice: Vec<i64> = (0..n).map(|_| rng.die(f)).collect();
        let mut kept = dice.clone();
        if let Some((high, k)) = keep { kept.sort(); if high { kept.reverse() } kept.truncate(k); }
        let v = sg * kept.iter().sum::<i64>();
        total += v;
        parts.push(json!({"text": t, "value": v, "dice": dice, "faces": f}));
        if bonus != 0 { total += sg * bonus; parts.push(json!({"text": format!("Bono de {}", crate::docs::stat(faces).unwrap_or(faces)), "value": sg * bonus, "dice": []})); }
    }
    Ok(json!({"total": total, "parts": parts}))
}

/// Desafío de Arkenadia: 1d20 + 1 por cada 10 puntos, con ventaja o desventaja.
/// `mode`: 1 ventaja, -1 desventaja, 0 normal. El 1 y el 20 naturales mandan sobre el resto.
pub fn challenge(stat: i64, dc: i64, mode: i64, rules: &Value, rng: &mut Rng) -> Value {
    let faces = rules["desafio"]["dado"].as_i64().unwrap_or(20);
    let per = rules["desafio"]["puntos_por_modificador"].as_i64().unwrap_or(10).max(1);
    let mut d = vec![rng.die(faces)];
    if mode != 0 { d.push(rng.die(faces)); }
    let nat = if mode > 0 { *d.iter().max().unwrap() } else { *d.iter().min().unwrap() };
    let total = nat + stat / per;
    json!({"dice": d, "natural": nat, "modifier": stat / per, "total": total, "dc": dc,
        "success": nat == faces || (nat != 1 && total >= dc), "critical": nat == faces, "fumble": nat == 1})
}

#[cfg(test)]
mod tests {
    use super::*;
    fn st(s: &str) -> Option<(i64, i64)> { (s == "Fuerza").then_some((25, 0)) }
    #[test]
    fn reproducible_y_en_rango() {
        let (mut a, mut b) = (Rng(7), Rng(7));
        for _ in 0..500 {
            let x = roll("2d6+1dFuerza-3", &st, &mut a).unwrap();
            assert_eq!(x, roll("2d6+1dfuerza-3", &st, &mut b).map(|mut v| { v["parts"][1]["text"] = json!("1dFuerza"); v }).unwrap());
            assert!((0..=34).contains(&x["total"].as_i64().unwrap()));
        }
        assert!(roll("2d20kh1", &st, &mut a).unwrap()["total"].as_i64().unwrap() <= 20);
    }
    #[test]
    fn el_bono_fijo_no_agranda_el_dado() {
        let st = |s: &str| (s == "Fuerza").then_some((5, 3));
        let mut r = Rng(4);
        let all: Vec<i64> = (0..400).map(|_| roll("1dFuerza", &st, &mut r).unwrap()["total"].as_i64().unwrap()).collect();
        assert_eq!((all.iter().min(), all.iter().max()), (Some(&4), Some(&8)));
        assert_eq!(roll("Fuerza", &st, &mut r).unwrap()["total"], 8);
    }
    #[test]
    fn rechaza_errores() {
        for e in ["", "1d", "d0", "1d20++3", "1d20+", "999d6", "hola", "1dArcano"] { assert!(roll(e, &st, &mut Rng(1)).is_err(), "{e}"); }
    }
    #[test]
    fn dado_uniforme() {
        let (mut r, mut c) = (Rng(3), [0; 6]);
        for _ in 0..60000 { c[r.die(6) as usize - 1] += 1; }
        assert!(c.iter().all(|x| (9500..10500).contains(x)), "{c:?}");
    }
    #[test]
    fn naturales_mandan() {
        let rules = json!({});
        let mut r = Rng(1);
        for _ in 0..2000 {
            let x = challenge(500, 5, 0, &rules, &mut r);
            if x["natural"] == 1 { assert_eq!(x["success"], false) }
            let y = challenge(0, 99, 0, &rules, &mut r);
            assert_eq!(y["success"], y["natural"] == 20);
        }
    }
}
