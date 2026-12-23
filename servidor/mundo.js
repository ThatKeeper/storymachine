// El mundo compartido: filas sueltas con número de revisión. Cualquiera que entra lee y escribe.
// `tx` abre una transacción y se recibe de fuera: Neon en la web, un Postgres dentro del proceso en las pruebas.
import { createHash, randomUUID } from 'node:crypto'

const TABLES = new Set(['documents', 'sections', 'branches', 'entities', 'profiles', 'portraits', 'events', 'event_participants', 'facts', 'knowledge', 'memories', 'relationships', 'contradictions', 'ai_runs', 'proposals', 'rulesets', 'classes', 'class_tiers', 'sheets', 'sheet_tiers', 'rolls', 'encounters', 'stories', 'chapters', 'scenes', 'scene_cast', 'scene_facts', 'discord_posts', 'discord_parts', 'blocks', 'block_links', 'photos', 'photo_files', 'map_items'])
const PAGE = 3_000_000, MAX = 4_400_000, ROW = 3_500_000, FULL = 900 * 1024 * 1024
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const SCHEMA = `
CREATE TABLE IF NOT EXISTS ajustes(clave text PRIMARY KEY, valor text NOT NULL);
CREATE SEQUENCE IF NOT EXISTS revision;
CREATE TABLE IF NOT EXISTS filas(tabla text NOT NULL, id text NOT NULL, datos jsonb NOT NULL, borrada boolean NOT NULL DEFAULT false, rev bigint NOT NULL, peso int NOT NULL, fecha timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tabla, id));
CREATE UNIQUE INDEX IF NOT EXISTS filas_rev ON filas(rev);
CREATE TABLE IF NOT EXISTS archivos(id text PRIMARY KEY, tipo text NOT NULL, bytes bytea NOT NULL, fecha timestamptz NOT NULL DEFAULT now());`

/** Separa una imagen incrustada. Mira los bytes, no lo que diga el envío. */
function picture(v) {
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/]+=*)$/.exec(v)
  if (!m || v.length > 700_000) return null
  const bytes = Buffer.from(m[2], 'base64')
  const ok = m[1] === 'webp' ? bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP' : m[1] === 'png' ? bytes.toString('latin1', 1, 4) === 'PNG' : bytes[0] === 0xff && bytes[1] === 0xd8
  return ok ? { id: createHash('sha256').update(bytes).digest('hex'), type: `image/${m[1]}`, bytes } : null
}
/** Comprueba un cambio y saca sus imágenes. Devuelve null si no se puede aceptar. */
function check(x, files) {
  if (!TABLES.has(x?.t) || typeof x.id !== 'string' || !/^[\w:.-]{1,120}$/.test(x.id)) return null
  if (x.del === true) return { tabla: x.t, id: x.id, borrar: true, nueva: false, cede: x.old === true, datos: {} }
  if (!x.set || typeof x.set !== 'object' || Array.isArray(x.set)) return null
  const datos = {}
  for (let [k, v] of Object.entries(x.set)) {
    if (!/^[a-z_]{1,40}$/.test(k) || !(v === null || typeof v === 'string' || Number.isFinite(v))) return null
    if (typeof v === 'string') {
      v = v.replaceAll('\0', '').toWellFormed()
      if (v.startsWith('data:')) { const p = picture(v); if (!p) return null; files.set(p.id, p); v = `/api/archivo?id=${p.id}` }
      if (k.endsWith('_json')) try { JSON.parse(v) } catch { return null }
    }
    datos[k] = v
  }
  if (JSON.stringify(datos).length > ROW || (datos.id ?? x.id) !== x.id) return null
  return { tabla: x.t, id: x.id, borrar: false, nueva: x.new === true, cede: x.old === true, datos }
}

export function world(tx) {
  let ready
  const setup = () => ready ??= tx(async (q) => {
    await q('SELECT pg_advisory_xact_lock(4801)')
    for (const s of SCHEMA.split(';').filter((x) => x.trim())) await q(s)
    await q("INSERT INTO ajustes VALUES('mundo',$1) ON CONFLICT DO NOTHING", [randomUUID()])
    return (await q("SELECT valor FROM ajustes WHERE clave='mundo'"))[0].valor
  }).catch((e) => { ready = undefined; throw e })
  /** Filas posteriores a `since`, en tandas que caben en una respuesta. */
  const after = async (q, since) => {
    const list = await q('SELECT tabla t, id, datos data, borrada gone, rev, total FROM (SELECT *, sum(peso) OVER (ORDER BY rev) total FROM filas WHERE rev>$1 ORDER BY rev LIMIT 3001) x ORDER BY rev', [since])
    const n = list.length <= 3000 && Number(list.at(-1)?.total ?? 0) <= PAGE ? list.length : Math.max(1, Math.min(3000, list.findIndex((r) => Number(r.total) > PAGE) >>> 0))
    const rows = list.slice(0, n)
    return { rev: Number(rows.at(-1)?.rev ?? since), last: n === list.length, rows: rows.map((r) => ({ t: r.t, id: r.id, data: r.data, gone: r.gone })) }
  }
  const num = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n >= 0 ? n : 0 }
  const fail = (e) => { console.error(e); return json({ error: 'La base de datos no responde.' }, 503) }
  return {
    async GET(req) {
      try {
        const id = await setup(), p = new URL(req.url).searchParams
        // Quien viene de otro mundo, o de ninguno, empieza desde el principio.
        return json({ world: id, ...await tx((q) => after(q, p.get('world') === id ? num(p.get('since')) : 0)) })
      } catch (e) { return fail(e) }
    },
    async POST(req) {
      try {
        const text = await req.text()
        if (text.length > MAX) return json({ error: 'El envío es demasiado grande.' }, 413)
        let b; try { b = JSON.parse(text) } catch { return json({ error: 'Petición desconocida.' }, 400) }
        const id = await setup()
        if (b?.world !== id) return json({ error: 'Ese mundo ya no existe.', world: id }, 409)
        if (!Array.isArray(b.changes) || b.changes.length > 3000) return json({ error: 'Petición desconocida.' }, 400)
        const files = new Map(), rows = new Map(), bad = []
        for (const x of b.changes) { const r = check(x, files); if (r) rows.set(`${r.tabla}/${r.id}`, r); else bad.push({ t: x?.t, id: x?.id }) }
        const out = await tx(async (q) => {
          // Un cambio detrás de otro: así las revisiones se ven en orden y nadie se salta ninguna.
          await q('SELECT pg_advisory_xact_lock(4801)')
          if (files.size && Number((await q('SELECT pg_database_size(current_database()) n'))[0].n) > FULL) return null
          for (const f of files.values()) await q('INSERT INTO archivos(id,tipo,bytes) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [f.id, f.type, f.bytes])
          // Lo borrado conserva sus datos. Lo antiguo (`cede`) solo rellena huecos.
          if (rows.size) await q(`INSERT INTO filas AS f(tabla,id,datos,borrada,rev,peso)
            SELECT c.tabla, c.id, c.datos, c.borrar, nextval('revision'), length(c.datos::text) FROM jsonb_to_recordset($1::jsonb) AS c(tabla text, id text, datos jsonb, borrar boolean, nueva boolean, cede boolean) WHERE NOT c.cede
            ON CONFLICT(tabla,id) DO UPDATE SET datos=f.datos||excluded.datos, rev=excluded.rev, fecha=now(), peso=length((f.datos||excluded.datos)::text),
              borrada=excluded.borrada OR (f.borrada AND NOT (excluded.tabla||'/'||excluded.id)=ANY($2::text[]))`, [JSON.stringify([...rows.values()]), [...rows].filter(([, r]) => r.nueva).map(([k]) => k)])
          if (rows.size) await q(`INSERT INTO filas AS f(tabla,id,datos,borrada,rev,peso)
            SELECT c.tabla, c.id, c.datos, false, nextval('revision'), length(c.datos::text) FROM jsonb_to_recordset($1::jsonb) AS c(tabla text, id text, datos jsonb, borrar boolean, cede boolean) WHERE c.cede AND NOT c.borrar
            ON CONFLICT(tabla,id) DO UPDATE SET datos=excluded.datos||f.datos, rev=excluded.rev, fecha=now(), peso=length((excluded.datos||f.datos)::text)`, [JSON.stringify([...rows.values()])])
          return after(q, num(b.since))
        })
        return out ? json({ world: id, bad, ...out }) : json({ error: 'La base de datos compartida está llena: no caben más fotos.' }, 507)
      } catch (e) { return fail(e) }
    },
    async FILE(req) {
      try {
        const id = new URL(req.url).searchParams.get('id') ?? ''
        await setup()
        const f = /^[0-9a-f]{64}$/.test(id) && (await tx((q) => q('SELECT tipo, bytes FROM archivos WHERE id=$1', [id])))[0]
        if (!f) return json({ error: 'Esa imagen no existe.' }, 404)
        return new Response(f.bytes, { headers: { 'Content-Type': f.tipo, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } })
      } catch (e) { return fail(e) }
    },
  }
}
/** Sin base de datos conectada la web sigue funcionando, cada navegador con su mundo. */
const off = async () => json({ off: true, error: 'Todavía no hay una base de datos conectada.' }, 503)
export const none = { GET: off, POST: off, FILE: off }

/** Transacciones sobre un `Pool` de `pg`. */
export const pooled = (pool) => async (f) => {
  const c = await pool.connect()
  let broken
  try {
    await c.query('BEGIN')
    const r = await f(async (s, p) => (await c.query(s, p)).rows)
    await c.query('COMMIT')
    return r
  } catch (e) { broken = await c.query('ROLLBACK').then(() => undefined, (x) => x); throw e } finally { c.release(broken) }
}
