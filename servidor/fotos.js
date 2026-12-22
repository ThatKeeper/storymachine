// Fotos compartidas: cualquiera las ve; solo quien tiene la clave las cambia.
// El almacén se recibe de fuera, y así las pruebas ejercitan esta misma lógica con uno en memoria.
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'

const KEY = /^(razas|bestiario|genetica|clases|trabajos|catalogo|documentos|lore)\/[a-z0-9-]{1,160}$/
const MAX = 700_000, PER = 40
const sha = (s) => createHash('sha256').update(s).digest()
const same = (a, b) => timingSafeEqual(sha(a), sha(b))
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

/** Acepta solo WebP y JPEG de verdad: mira los bytes, no lo que diga el envío. */
function picture(v) {
  const m = typeof v === 'string' && v.length <= MAX && /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+=*)$/.exec(v)
  if (!m) return null
  const bytes = Buffer.from(m[2], 'base64')
  const ok = m[1] === 'webp' ? bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP' : bytes[0] === 0xff && bytes[1] === 0xd8
  return ok ? { bytes, type: `image/${m[1]}`, ext: m[1] === 'webp' ? 'webp' : 'jpg' } : null
}

export function service(store, secret) {
  /** Aplica un cambio al índice. Si otra persona escribió a la vez, vuelve a leerlo y lo repite. */
  async function change(f) {
    for (let i = 0; i < 6; i++) {
      const { index, etag } = await store.read()
      const fotos = structuredClone(index.fotos), bad = f(fotos)
      if (bad) return { bad }
      const next = { rev: index.rev + 1, fotos }
      if (await store.write(next, etag)) return { next }
      await new Promise((r) => setTimeout(r, 150 * (i + 1)))
    }
    return { bad: ['Otra persona está cambiando las fotos. Prueba otra vez.', 409] }
  }
  return {
    async GET() {
      try { return json((await store.read()).index, 200, { 'Vercel-CDN-Cache-Control': 'max-age=30, stale-while-revalidate=300' }) }
      catch (e) { console.error(e); return json({ error: 'No se pudieron leer las fotos compartidas.' }, 503) }
    },
    async POST(req) {
      if (!secret) return json({ error: 'Falta configurar la clave de las fotos.' }, 503)
      if (!same(req.headers.get('x-clave') ?? '', secret)) return json({ error: 'La clave de las fotos no es correcta.' }, 401)
      try {
        const b = await req.json().catch(() => null)
        if (b?.op === 'probar') return json({ ok: true })
        if (!KEY.test(b?.key ?? '')) return json({ error: 'Esa entrada no admite fotos compartidas.' }, 400)
        const find = (fotos) => (fotos[b.key] ?? []).find((x) => x.id === b.id)
        let r, drop
        if (b.op === 'añadir') {
          const image = picture(b.image), thumb = picture(b.thumb)
          if (!image || !thumb) return json({ error: 'Esa imagen no se puede usar.' }, 400)
          const full = ['Esa entrada ya tiene 40 fotos.', 400]
          if (((await store.read()).index.fotos[b.key]?.length ?? 0) >= PER) return json({ error: full[0] }, full[1])
          const id = randomUUID(), one = { id, image: `${id}.${image.ext}`, thumb: `${id}-m.${thumb.ext}` }
          await Promise.all([store.put(one.image, image.bytes, image.type), store.put(one.thumb, thumb.bytes, thumb.type)])
          r = await change((f) => { const l = (f[b.key] ??= []); if (l.length >= PER) return full; l.push(one) })
          if (r.bad) drop = one
        } else if (b.op === 'portada') r = await change((f) => { const x = find(f); if (!x) return ['Esa foto ya no existe.', 404]; f[b.key] = [x, ...f[b.key].filter((y) => y !== x)] })
        else if (b.op === 'borrar') r = await change((f) => { drop = find(f); if (!drop) return ['Esa foto ya no existe.', 404]; f[b.key] = f[b.key].filter((y) => y !== drop); if (!f[b.key].length) delete f[b.key] })
        else return json({ error: 'Petición desconocida.' }, 400)
        // Un archivo suelto no se ve en ningún sitio: si no se puede borrar, no es un fallo para quien lo pidió.
        if (drop && (b.op === 'añadir' || r.next)) await store.del([drop.image, drop.thumb]).catch(console.error)
        return r.bad ? json({ error: r.bad[0] }, r.bad[1]) : json(r.next)
      } catch (e) { console.error(e); return json({ error: 'No se pudo guardar en el almacén de fotos. Prueba otra vez.' }, 503) }
    },
  }
}

/** Almacén en memoria para la vista previa y las pruebas. */
export function memory() {
  let index = { rev: 0, fotos: {} }
  const files = new Map()
  return {
    files,
    read: async () => ({ index, etag: String(index.rev) }),
    write: async (next, etag) => { if (etag !== String(index.rev)) return false; index = next; return true },
    put: async (n, bytes, type) => { files.set(n, { bytes, type }) },
    del: async (l) => { for (const n of l) files.delete(n) },
  }
}
