import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blobStore } from './almacen.js'
import { memory, service } from './fotos.js'

const pic = 'data:image/webp;base64,' + Buffer.from('RIFF0000WEBPdatos').toString('base64')
const setup = (store = memory()) => {
  const api = service(store, 'secreta')
  const send = async (body, clave = 'secreta') => { const r = await api.POST(new Request('http://x/api/fotos', { method: 'POST', headers: { 'x-clave': clave }, body: JSON.stringify(body) })); return [r.status, await r.json()] }
  return { store, send, add: (key = 'razas/elfos') => send({ op: 'añadir', key, image: pic, thumb: pic }), read: async () => (await api.GET()).json() }
}
test('sin la clave correcta no se cambia nada, y sin clave configurada tampoco', async () => {
  const { send, read, store } = setup()
  for (const op of ['probar', 'añadir', 'borrar']) for (const k of ['', 'otra']) assert.equal((await send({ op, key: 'razas/elfos', image: pic, thumb: pic }, k))[0], 401)
  assert.deepEqual([(await read()).fotos, store.files.size], [{}, 0])
  assert.equal((await service(memory(), undefined).POST(new Request('http://x', { method: 'POST', body: '{}' }))).status, 503)
})
test('añadir, elegir portada y borrar', async () => {
  const { send, add, read, store } = setup()
  await add(); await add(); const [a, b] = (await read()).fotos['razas/elfos']
  await send({ op: 'portada', key: 'razas/elfos', id: b.id }); assert.deepEqual((await read()).fotos['razas/elfos'].map((x) => x.id), [b.id, a.id])
  await send({ op: 'borrar', key: 'razas/elfos', id: b.id }); assert.equal(store.files.size, 2)
  assert.equal((await send({ op: 'borrar', key: 'razas/elfos', id: b.id }))[0], 404)
  await send({ op: 'borrar', key: 'razas/elfos', id: a.id }); assert.deepEqual([(await read()).fotos, store.files.size], [{}, 0])
})
test('rechaza entradas ajenas y archivos que no son imágenes', async () => {
  const { send, add, store } = setup()
  for (const k of ['mundo/x', '../indice', 'razas/../x', '__proto__', '']) assert.equal((await add(k))[0], 400)
  for (const image of ['https://x.y/a.webp', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/webp;base64,aG9sYQ==', null]) assert.equal((await send({ op: 'añadir', key: 'razas/elfos', image, thumb: pic }))[0], 400)
  assert.equal(store.files.size, 0)
})
test('dos subidas a la vez se conservan', async () => {
  const { add, read } = setup()
  const r = await Promise.all([add(), add(), add()])
  assert.deepEqual(r.map((x) => x[0]), [200, 200, 200]); assert.equal((await read()).fotos['razas/elfos'].length, 3)
})
test('si el almacén falla, se avisa y no quedan archivos sueltos', async () => {
  const store = memory(); store.write = async () => false
  const { add } = setup(store); assert.equal((await add())[0], 409); assert.equal(store.files.size, 0)
})

/** Un Vercel Blob de mentira: lo primero que se lee de cada dirección se repite aunque el archivo cambie. */
function slowBlob() {
  class BlobNotFoundError extends Error {}
  const real = new Map(), cdn = new Map(), pause = () => new Promise((r) => setTimeout(r, Math.random() * 4))
  return { real, cdn, BlobNotFoundError,
    head: async (n) => { await pause(); if (!real.has(n)) throw new BlobNotFoundError(); return { url: n, pathname: n } },
    put: async (n, body, o) => { await pause(); if (real.has(n) && !o.allowOverwrite) throw new Error('This blob already exists'); real.set(n, body) },
    del: async (l) => { for (const n of [l].flat()) real.delete(n) },
    get: async (n) => { await pause(); if (!cdn.has(n)) cdn.set(n, real.get(n)); return new Response(cdn.get(n)) } }
}
test('con la caché atrasada, varios servidores a la vez no pierden ni repiten fotos', async () => {
  const b = slowBlob(), open = () => setup(blobStore(b, b.get))
  const one = open(), two = open()
  await one.add(); await open().read() // la copia queda atrasada en la caché desde aquí
  for (let i = 0; i < 4; i++) assert.deepEqual((await Promise.all([one.add(), two.add('razas/enanos')])).map((r) => r[0]), [200, 200])
  const { rev, fotos } = await open().read()
  assert.deepEqual([rev, fotos['razas/elfos'].length, fotos['razas/enanos'].length], [9, 5, 4])
  const id = fotos['razas/elfos'][4].id
  assert.equal((await open().send({ op: 'portada', key: 'razas/elfos', id }))[0], 200); assert.equal((await two.read()).fotos['razas/elfos'][0].id, id)
  assert.equal((await one.send({ op: 'borrar', key: 'razas/elfos', id }))[0], 200); assert.equal((await open().read()).fotos['razas/elfos'].length, 4)
})
