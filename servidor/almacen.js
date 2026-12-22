// Vercel Blob sirve los archivos públicos a través de una caché que tarda hasta un minuto en notar un cambio.
// Por eso cada cambio del índice es un archivo nuevo, `indice/N.json`, que no se reescribe: crear el N es lo que decide
// quién llegó antes. `indice.json` es una copia que puede ir atrasada y solo sirve para no empezar a buscar desde cero.
const COPY = 'indice.json', version = (n) => `indice/${n}.json`, YEAR = 31_536_000, KEEP = 200

export function blobStore({ put, del, head, BlobNotFoundError }, get = fetch) {
  let known = { rev: 0, fotos: {} }
  const find = async (n) => { try { return await head(n) } catch (e) { if (e instanceof BlobNotFoundError) return null; throw e } }
  const load = async (h) => { const r = await get(h.url); if (!r.ok) throw new Error(`No se pudo leer ${h.pathname}: ${r.status}`); return r.json() }
  return {
    async read() {
      if (!known.rev) { const h = await find(COPY); if (h) { const c = await load(h); if (c.rev > known.rev) known = c } }
      let index = known
      for (let h; (h = await find(version(index.rev + 1))); ) index = await load(h)
      if (index.rev > known.rev) known = index
      return { index, etag: index.rev }
    },
    async write(next, rev) {
      const body = JSON.stringify(next), json = { access: 'public', contentType: 'application/json' }
      try { await put(version(rev + 1), body, { ...json, allowOverwrite: false, cacheControlMaxAge: YEAR }) }
      catch (e) { if (await find(version(rev + 1))) return false; throw e }
      if (next.rev > known.rev) known = next
      // Desde aquí el cambio ya está hecho: la copia y la limpieza pueden fallar sin consecuencias.
      await put(COPY, body, { ...json, allowOverwrite: true, cacheControlMaxAge: 60 }).catch(console.error)
      if (next.rev > KEEP) await del(version(next.rev - KEEP)).catch(console.error)
      return true
    },
    put: (n, bytes, contentType) => put(`fotos/${n}`, bytes, { access: 'public', contentType, cacheControlMaxAge: YEAR }),
    del: (l) => del(l.map((n) => `fotos/${n}`)),
  }
}
