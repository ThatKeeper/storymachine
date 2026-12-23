import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { local } from './local.js'
import { none, pooled, world } from './mundo.js'

const png = 'data:image/png;base64,' + Buffer.from('\x89PNG\r\n\x1a\nuna imagen de mentira', 'latin1').toString('base64')
const backends = { 'en el proceso': local() }
// Con PRUEBA_PG se repite todo contra un Postgres de verdad y varias conexiones a la vez.
if (process.env.PRUEBA_PG) {
  const { default: pg } = await import('pg'), pool = new pg.Pool({ connectionString: process.env.PRUEBA_PG, max: 6 })
  after(() => pool.end())
  await pool.query('DROP TABLE IF EXISTS ajustes, filas, archivos; DROP SEQUENCE IF EXISTS revision')
  backends['Postgres'] = () => world(pooled(pool))
}
for (const [kind, open] of Object.entries(backends)) {
  const client = (name) => {
    const api = open(name); let id
    const get = async (since = 0) => { const r = await (await api.GET(new Request(`http://x/api/mundo?since=${since}&world=${id}`))).json(); id = r.world; return r }
    const post = async (changes, since = 0, w) => { if (!id) await get(); const r = await api.POST(new Request('http://x/api/mundo', { method: 'POST', body: JSON.stringify({ world: w ?? id, since, changes }) })); return { status: r.status, ...await r.json() } }
    return { api, get, post }
  }
  const e = (id, set, more) => ({ t: 'entities', id, set, ...more })
  test(`${kind}: fusiona campos, borra sin perder y revive`, async () => {
    const { get, post } = client('a')
    const r = await post([e('uno', { id: 'uno', name: 'Aria', summary: 'x', aliases_json: '[]' }, { new: true })])
    assert.equal(r.status, 200); const from = r.rev
    await post([e('uno', { summary: 'y\0' })]); await post([e('uno', { name: 'Aria II' })])
    let l = await get(from); assert.equal(l.rows.length, 1); assert.deepEqual([l.rows[0].data.name, l.rows[0].data.summary, l.last], ['Aria II', 'y', true])
    await post([{ t: 'entities', id: 'uno', del: true }]); await post([e('uno', { summary: 'tarde' })])
    assert.equal((await get()).rows.find((x) => x.id === 'uno').gone, true)
    await post([e('uno', { id: 'uno', name: 'Aria', summary: 'z' }, { new: true })]); l = (await get()).rows.find((x) => x.id === 'uno'); assert.deepEqual([l.gone, l.data.summary], [false, 'z'])
  })
  test(`${kind}: lo antiguo solo rellena huecos`, async () => {
    const { get, post } = client('b')
    await post([e('dos', { name: 'Nuevo' }, { new: true }), e('fuera', { name: 'x' }, { new: true })]); await post([{ t: 'entities', id: 'fuera', del: true }])
    await post([e('dos', { name: 'Viejo', notes: 'n' }, { new: true, old: true }), e('tres', { name: 'Solo aquí' }, { new: true, old: true }), e('fuera', { name: 'x' }, { new: true, old: true })])
    const l = Object.fromEntries((await get()).rows.map((x) => [x.id, x]))
    assert.deepEqual([l.dos.data, l.tres.data.name, l.fuera.gone], [{ name: 'Nuevo', notes: 'n' }, 'Solo aquí', true])
  })
  test(`${kind}: las imágenes salen de la fila y se sirven aparte`, async () => {
    const { api, post } = client('c')
    const r = await post([{ t: 'photo_files', id: 'f', new: true, set: { id: 'f', image: png, thumb: png } }]), url = r.rows.find((x) => x.id === 'f').data.image
    assert.match(url, /^\/api\/archivo\?id=[0-9a-f]{64}$/)
    const f = await api.FILE(new Request(`http://x${url}`)); assert.equal(f.headers.get('content-type'), 'image/png'); assert.equal(Buffer.from(await f.arrayBuffer()).toString('base64'), png.split(',')[1])
    assert.equal((await api.FILE(new Request('http://x/api/archivo?id=../x'))).status, 404)
  })
  test(`${kind}: rechaza lo que no encaja sin perder el resto`, async () => {
    const { post } = client('d')
    const r = await post([e('bien', { name: 'Bien' }, { new: true }), { t: 'meta', id: 'x', set: {} }, e('x y', { name: 'a' }), e('m1', { 'name"; drop': 'a' }), e('m2', { aliases_json: '{' }), e('m3', { image: 'data:image/svg+xml;base64,PHN2Zz4=' }), e('m4', { name: { a: 1 } }), null])
    assert.equal(r.bad.length, 7); assert.ok(r.rows.some((x) => x.id === 'bien'))
    assert.equal((await post([], 0, 'otro')).status, 409)
  })
  test(`${kind}: varios a la vez no se saltan nada, y se lee por tandas`, async () => {
    const many = Array.from({ length: 6 }, () => client('e')), base = (await many[0].get()).rev
    let since = base, seen = new Set(), done = false
    const reader = (async () => { while (!done) { const r = await many[5].get(since); r.rows.forEach((x) => seen.add(x.id)); since = r.rev } })()
    await Promise.all(many.slice(0, 5).map(async (c, i) => { for (let k = 0; k < 8; k++) await c.post([e(`c${i}-${k}`, { name: 'n' }, { new: true })]) }))
    done = true; await reader; for (const x of (await many[5].get(since)).rows) seen.add(x.id)
    assert.equal([...seen].filter((x) => /^c\d-\d$/.test(x)).length, 40)
    const start = since; for (const i of [1, 2, 3]) await many[0].post([e(`gordo${i}`, { notes: 'á'.repeat(1_300_000) }, { new: true })], start + 99)
    const a = await many[0].get(start); assert.deepEqual([a.last, a.rows.length], [false, 2]); const b = await many[0].get(a.rev); assert.deepEqual([b.last, b.rows.length], [true, 1])
  })
}
test('sin base de datos lo dice', async () => { const r = await none.GET(); assert.equal(r.status, 503); assert.equal((await r.json()).off, true) })
