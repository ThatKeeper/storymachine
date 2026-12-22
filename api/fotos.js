import { BlobNotFoundError, BlobPreconditionFailedError, del, head, put } from '@vercel/blob'
import { service } from '../servidor/fotos.js'

const INDEX = 'indice.json', YEAR = 31_536_000
const plain = (e) => (e ?? '').replace(/^W\//, '').replaceAll('"', '')
const store = {
  // Un archivo público puede llegar en una copia antigua: se compara su versión con la que declara el almacén.
  async read() {
    let h
    try { h = await head(INDEX) } catch (e) { if (e instanceof BlobNotFoundError) return { index: { rev: 0, fotos: {} } }; throw e }
    for (let i = 0; i < 4; i++) {
      const r = await fetch(`${h.url}?v=${encodeURIComponent(plain(h.etag))}${i ? `-${Date.now()}` : ''}`, { cache: 'no-store' })
      if (r.ok && plain(r.headers.get('etag')) === plain(h.etag)) return { index: await r.json(), etag: h.etag }
      await new Promise((ok) => setTimeout(ok, 200))
      h = await head(INDEX)
    }
    throw new Error('El índice de fotos llega desactualizado.')
  },
  async write(next, etag) {
    try { await put(INDEX, JSON.stringify(next), { access: 'public', contentType: 'application/json', cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag } : { allowOverwrite: false }) }); return true }
    catch (e) { if (e instanceof BlobPreconditionFailedError || (!etag && /already exists/i.test(e.message))) return false; throw e }
  },
  put: (n, bytes, contentType) => put(`fotos/${n}`, bytes, { access: 'public', contentType, cacheControlMaxAge: YEAR }),
  del: (l) => del(l.map((n) => `fotos/${n}`)),
}
export const { GET, POST } = service(store, process.env.CLAVE_FOTOS)
