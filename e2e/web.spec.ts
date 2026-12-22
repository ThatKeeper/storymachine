import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import middleware from '../middleware'

const person = async (page: Page, n: string) => {
  await page.goto('/#/mundo')
  await page.locator('header').getByRole('button', { name: 'Crear ficha' }).click()
  await page.getByRole('dialog').getByLabel('Nombre').fill(n)
  await page.getByRole('dialog').getByRole('button', { name: 'Crear ficha' }).click()
  await expect(page.getByRole('heading', { name: n })).toBeVisible()
}
const count = async (page: Page, n: number) => { await page.goto('/#/mundo'); await expect(page.locator('.index > li')).toHaveCount(n) }

test('la contraseña protege toda la web', async () => {
  const ask = (h?: string) => middleware(new Request('https://x.test/assets/nucleo.wasm', { headers: h ? { authorization: h } : {} }))
  const basic = (s: string) => `Basic ${Buffer.from(s).toString('base64')}`
  delete process.env.CLAVE_ACCESO
  expect((await ask(basic('yo:')))!.status).toBe(503)
  process.env.CLAVE_ACCESO = 'corta'
  expect((await ask(basic('yo:corta')))!.status).toBe(503)
  process.env.CLAVE_ACCESO = 'ñandú:azul 2026'
  for (const h of [undefined, 'Basic', 'Basic %%%', 'Bearer x', basic('yo:'), basic('yo:ñandú')]) expect((await ask(h))!.status, h).toBe(401)
  expect((await ask(basic('yo:ñandú:azul 2026')))!.headers.get('x-middleware-next')).toBe('1')
})

test('el mundo sobrevive al cierre, se descarga y se vuelve a abrir', async ({ page, context, browser }) => {
  await person(page, 'Aria')
  await page.close()
  const p2 = await context.newPage()
  await count(p2, 1)
  await p2.goto('/#/ajustes')
  const [d] = await Promise.all([p2.waitForEvent('download'), p2.getByRole('button', { name: 'Descargar mundo' }).click()])
  const file = await d.path()
  expect(readFileSync(file).subarray(0, 15).toString()).toBe('SQLite format 3')
  const [z] = await Promise.all([p2.waitForEvent('download'), p2.getByRole('button', { name: 'Exportar a Markdown' }).click()])
  expect(readFileSync(await z.path()).toString('latin1')).toContain('Mundo/personaje/Aria.md')

  // En otro navegador, sin datos: se abre el archivo y luego se vuelve a la copia anterior.
  const other = await (await browser.newContext({ baseURL: 'http://127.0.0.1:4173' })).newPage()
  await person(other, 'Borin'); await person(other, 'Celia')
  await other.goto('/#/ajustes')
  const open = async (f: { name: string; mimeType: string; buffer: Buffer }) => {
    await other.locator('input[type=file]').setInputFiles(f)
    await other.getByRole('button', { name: `Abrir ${f.name}` }).click()
    await other.getByRole('button', { name: /Sustituir el mundo actual por / }).click()
  }
  await open({ name: 'roto.arkenadia', mimeType: '', buffer: Buffer.alloc(9000, 7) })
  await expect(other.locator('.toast.bad')).toContainText('dañada')
  await open({ name: 'mio.arkenadia', mimeType: '', buffer: readFileSync(file) })
  await expect(other.locator('.toast')).toContainText('Mundo abierto')
  await count(other, 1)
  await other.reload(); await count(other, 1)
  await other.goto('/#/ajustes')
  await other.locator('.line').filter({ hasText: 'Antes de restaurar' }).getByRole('button', { name: 'Restaurar' }).click()
  await other.getByRole('button', { name: 'Sustituir el mundo actual por esta copia' }).click()
  await expect(other.locator('.toast')).toContainText('Mundo restaurado')
  await count(other, 2)
})

test('una segunda pestaña avisa en vez de pisar el mundo', async ({ page, context }) => {
  await person(page, 'Aria')
  const second = await context.newPage()
  await second.goto('/#/mundo')
  await expect(second.locator('main')).toContainText('abierta en otra pestaña', { timeout: 10_000 })
})

test('Claude: copiar la consulta y pegar la respuesta', async ({ page }) => {
  await page.goto('/#/claude')
  await page.getByLabel('Usar ayuda de Claude').click()
  await page.getByLabel('Pregunta').fill('¿Quién es Talah?')
  await page.getByRole('button', { name: 'Preparar consulta' }).click()
  await page.getByRole('button', { name: 'Copiar consulta' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Eres un asistente[^]*¿Quién es Talah\?/)
  await page.getByLabel('Pega aquí la respuesta').fill('Es la Biday de la vida.')
  await page.getByRole('button', { name: 'Usar respuesta' }).click()
  await expect(page.locator('.answer')).toContainText('Biday de la vida')
})
