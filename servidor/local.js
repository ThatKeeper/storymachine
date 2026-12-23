// Una base de datos dentro del proceso, para desarrollar y probar. Cada nombre es un mundo aparte.
import { PGlite } from '@electric-sql/pglite'
import { world } from './mundo.js'

export function local() {
  const db = new PGlite(), all = new Map()
  let turn = Promise.resolve()
  return (name) => {
    const schema = `m_${name.replace(/\W/g, '').slice(0, 40)}`
    if (!all.has(schema)) {
      let made = false
      const tx = (f) => {
        const run = turn.then(async () => {
          if (!made) { await db.exec(`CREATE SCHEMA IF NOT EXISTS ${schema}`); made = true }
          return db.transaction(async (t) => { await t.exec(`SET LOCAL search_path TO ${schema}`); return f(async (s, p) => (await t.query(s, p)).rows) })
        })
        turn = run.catch(() => {})
        return run
      }
      all.set(schema, world(tx))
    }
    return all.get(schema)
  }
}
