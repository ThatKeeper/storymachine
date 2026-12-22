//! Limpieza de texto procedente de Discord/Obsidian y troceado de mensajes largos.
use regex::Regex;
use std::sync::LazyLock;
use unicode_normalization::UnicodeNormalization;

macro_rules! re { ($n:ident, $p:expr) => { static $n: LazyLock<Regex> = LazyLock::new(|| Regex::new($p).unwrap()); }; }
re!(LINK, r"\[([^\]]*)\]\([^)]*\)");
re!(MENTION, r"<(@[&!]?|#|a?:\w+:)\d+>?");
re!(MARKS, r"\*\*|__|`+|\|\||~~");
re!(SPACES, r"[ \t]{2,}");

fn is_decor(c: char) -> bool {
    matches!(c, '\u{2500}'..='\u{25FF}' | '\u{200B}'..='\u{200F}' | '\u{2060}'..='\u{206F}' | '\u{FEFF}' | '\u{FE00}'..='\u{FE0F}' | '\u{FFFD}')
}
fn is_fancy(c: char) -> bool { matches!(c, '\u{1D400}'..='\u{1D7FF}' | '\u{FF21}'..='\u{FF5A}') }

/// Quita adornos y marcas, conservando el contenido. El documento original nunca se toca.
pub fn clean_line(l: &str) -> String {
    let s: String = l.chars().map(|c| if is_fancy(c) { c.to_string().nfkc().collect() } else { c.to_string() }).collect();
    let s = LINK.replace_all(&s, "$1");
    let s = MENTION.replace_all(&s, "");
    let s = MARKS.replace_all(&s, "");
    let s: String = s.chars().filter(|c| !is_decor(*c)).collect();
    let mut t = s.trim();
    loop {
        let n = t.trim_start_matches(['>', '➢', '➣', '➤', '⟢', '✷', '•']).trim_start();
        let n = n.strip_prefix("-# ").unwrap_or(n);
        if n.len() == t.len() { break; }
        t = n;
    }
    let mut out = SPACES.replace_all(t, " ").trim().to_string();
    if out.matches('*').count() >= 2 || out.starts_with('*') || out.ends_with('*') { out = out.replace('*', ""); }
    out.trim().to_string()
}

pub struct Section { pub heading: String, pub level: i64, pub line: i64, pub body: String }

/// Divide un documento en secciones según sus títulos (Markdown o tipografía decorativa).
pub fn sections(title: &str, src: &str) -> Vec<Section> {
    let mut out = vec![Section { heading: title.into(), level: 0, line: 1, body: String::new() }];
    let mut front = src.trim_start_matches('\u{feff}').starts_with("---");
    let mut fence = false;
    for (i, raw) in src.lines().enumerate() {
        if front { if i > 0 && raw.trim() == "---" { front = false; } continue; }
        if raw.trim_start().starts_with("```") { fence = !fence; continue; }
        let t = raw.trim_start();
        let hashes = t.chars().take_while(|c| *c == '#').count();
        let md = !fence && (1..=6).contains(&hashes) && t[hashes..].starts_with(' ');
        let letters = raw.chars().filter(|c| c.is_alphabetic() || is_fancy(*c)).count();
        let fancy = letters >= 4 && raw.chars().filter(|c| is_fancy(*c)).count() * 10 >= letters * 8 && raw.chars().count() < 90 && !raw.contains(':');
        let c = clean_line(if md { &t[hashes..] } else { raw });
        if (md || fancy) && !c.is_empty() {
            out.push(Section { heading: c, level: if md { hashes as i64 } else { 1 }, line: i as i64 + 1, body: String::new() });
        } else {
            let b = &mut out.last_mut().unwrap().body;
            if c.is_empty() { if !b.is_empty() && !b.ends_with("\n\n") { b.push('\n'); } } else { b.push_str(&c); b.push('\n'); }
        }
    }
    for s in &mut out { s.body = s.body.trim().to_string(); }
    if out[0].body.is_empty() && out.len() > 1 { out.remove(0); }
    out
}

/// Longitud como la cuenta Discord en el peor caso (unidades UTF-16).
pub fn discord_len(s: &str) -> usize { s.encode_utf16().count() }

/// Trocea un texto en mensajes de `max` caracteres como máximo sin perder contenido.
/// Prefiere cortar entre párrafos, luego líneas, frases y palabras.
pub fn split_message(text: &str, max: usize) -> Vec<String> {
    let mut rest = text.trim();
    let mut out = vec![];
    while discord_len(rest) > max {
        let (mut used, mut limit) = (0, 0);
        for (i, c) in rest.char_indices() {
            used += c.len_utf16();
            if used > max { break; }
            limit = i + c.len_utf8();
        }
        let head = &rest[..limit];
        let min = head.len() / 3; // evita trozos ridículamente cortos
        let cut = [("\n\n", 0), ("\n", 0), (". ", 1), ("? ", 1), ("! ", 1), ("… ", '…'.len_utf8()), (" ", 0)]
            .iter().find_map(|(sep, keep)| head.rfind(sep).map(|p| p + keep).filter(|p| *p > min))
            .unwrap_or(limit);
        out.push(rest[..cut].trim_end().to_string());
        rest = rest[cut..].trim_start();
    }
    if !rest.is_empty() { out.push(rest.to_string()); }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn trocea_sin_perder_nada() {
        let t = (0..900).map(|i| format!("Palabra{i} ñandú{}", if i % 7 == 0 { ".\n\n" } else { " " })).collect::<String>();
        let p = split_message(&t, 2000);
        assert!(p.len() > 5 && p.iter().all(|x| discord_len(x) <= 2000));
        let norm = |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ");
        assert_eq!(norm(&p.join(" ")), norm(&t));
    }
    #[test]
    fn trocea_texto_sin_espacios_y_emojis() {
        let p = split_message(&"🜂".repeat(1500), 2000);
        assert_eq!(p.concat(), "🜂".repeat(1500));
        assert!(p.iter().all(|x| discord_len(x) <= 2000));
        assert!(split_message("   ", 2000).is_empty());
    }
    #[test]
    fn limpia_adornos() {
        assert_eq!(clean_line("## ⟢ **`TIER 1: X`**"), "## ⟢ TIER 1: X");
        assert_eq!(clean_line("> **`➣ Clavar:`**"), "Clavar:");
        assert_eq!(clean_line("╔══════╗"), "");
        let s = sections("d", "---\na: 1\n---\n𝐀𝐡𝐥𝐚𝐬𝐭𝐞𝐟, 𝐋𝐚\ntexto\n# Otro\nx");
        assert_eq!(s.iter().map(|s| s.heading.as_str()).collect::<Vec<_>>(), ["Ahlastef, La", "Otro"]);
    }
}
