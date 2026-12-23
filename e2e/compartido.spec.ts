import { type Browser, expect, type Page, test } from '@playwright/test'

const URL = 'http://127.0.0.1:4173'
/** Un navegador distinto que entra en el mundo compartido `name`. */
async function visitor(browser: Browser, name: string) {
  const c = await browser.newContext({ baseURL: URL, viewport: { width: 1280, height: 850 } })
  await c.addCookies([{ name: 'mundo', value: name, url: URL }])
  return c
}
const world = () => `w${Date.now()}${Math.floor(Math.random() * 1e6)}`
async function create(page: Page, n: string) {
  await page.goto('/#/mundo'); await page.locator('header').getByRole('button', { name: 'Crear ficha' }).click()
  await page.getByRole('dialog').getByLabel('Nombre').fill(n); await page.getByRole('dialog').getByRole('button', { name: 'Crear ficha' }).click()
  await expect(page.getByRole('heading', { name: n })).toBeVisible()
}
const card = (page: Page, n: string) => page.locator('.forum .post', { hasText: n })

test('lo que hace uno lo ven los demás, sin recargar y con sus fotos', async ({ browser }) => {
  const name = world(), a = await (await visitor(browser, name)).newPage(), b = await (await visitor(browser, name)).newPage()
  await b.goto('/#/mundo'); await create(a, 'Aria')
  await expect(card(b, 'Aria')).toBeVisible({ timeout: 15_000 })
  // Los dos cambian la misma ficha a la vez, cada uno un campo.
  const url = a.url(); await a.getByRole('tab', { name: 'Perfil' }).click(); await b.goto(url); await b.getByRole('tab', { name: 'Perfil' }).click()
  await a.getByLabel('Nombre', { exact: true }).fill('Aria del Mar'); await b.getByLabel('Resumen').fill('Una sirena')
  await expect(b.locator('h1')).toHaveText('Aria del Mar', { timeout: 15_000 }); await expect(a.getByLabel('Resumen')).toHaveValue('Una sirena', { timeout: 15_000 })
  await a.getByLabel('Añadir fotos de Aria del Mar').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: await a.screenshot() })
  await expect(b.locator('.cover img')).toHaveAttribute('src', /^\/api\/archivo\?id=/, { timeout: 15_000 })
  expect(await b.locator('.cover img').evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBeGreaterThan(1000)
  // Quien llega después lo encuentra todo.
  const c = await (await visitor(browser, name)).newPage(); await c.goto('/#/personajes'); await expect(c.getByText('Aria del Mar')).toBeVisible({ timeout: 15_000 })
  for (const p of [a, b, c]) await p.context().close()
})

test('los datos viejos de cada navegador se suben solos y se suman', async ({ browser }) => {
  const name = world(), old = async (n: string) => { const c = await visitor(browser, 'sin-base'), p = await c.newPage(); await create(p, n); await p.goto('/#/ajustes'); await expect(p.getByText('aún no tiene una base de datos')).toBeVisible(); return { c, p } }
  const [a, b] = await Promise.all([old('Leo'), old('Mara')])
  // Se conecta la base de datos y vuelven a entrar.
  for (const { c, p } of [a, b]) { await c.addCookies([{ name: 'mundo', value: name, url: URL }]); await p.goto('/#/mundo'); await p.reload(); await expect(p.locator('.toast', { hasText: 'ya está en la base compartida' })).toBeVisible({ timeout: 20_000 }) }
  await expect(card(b.p, 'Leo')).toBeVisible({ timeout: 15_000 }); await expect(card(a.p, 'Mara')).toBeVisible({ timeout: 15_000 })
  const c = await (await visitor(browser, name)).newPage(); await c.goto('/#/mundo'); await expect(c.locator('.forum > li')).toHaveCount(2, { timeout: 20_000 }); await expect(c.locator('.toast', { hasText: 'base compartida' })).toHaveCount(0)
  // Volver a entrar no lo repite.
  await a.p.reload(); await a.p.waitForTimeout(2500); await expect(a.p.locator('.forum > li')).toHaveCount(2); await expect(a.p.locator('.toast', { hasText: 'base compartida' })).toHaveCount(0)
  for (const x of [a.c, b.c, c.context()]) await x.close()
})

test('varias pestañas a la vez, y cerrar la primera no corta a las demás', async ({ browser }) => {
  const c = await visitor(browser, world()), one = await c.newPage(); await create(one, 'Aria')
  const two = await c.newPage(); await two.goto('/#/mundo'); await expect(card(two, 'Aria')).toBeVisible()
  await create(two, 'Borin'); await one.goto('/#/mundo'); await expect(card(one, 'Borin')).toBeVisible()
  const three = await c.newPage(); await three.goto('/#/mundo'); await expect(card(three, 'Borin')).toBeVisible()
  await one.close(); await create(two, 'Celia'); await expect(card(three, 'Celia')).toBeVisible()
  const [d] = await Promise.all([three.waitForEvent('download'), three.goto('/#/ajustes').then(() => three.getByRole('button', { name: 'Descargar mundo' }).click())]); expect(d.suggestedFilename()).toMatch(/\.arkenadia$/)
  await two.close(); await three.goto('/#/mundo'); await three.reload(); await expect(three.locator('.forum > li')).toHaveCount(3)
  await c.close()
})

test('sin conexión se sigue trabajando y se sube al volver', async ({ browser }) => {
  const name = world(), c = await visitor(browser, name), a = await c.newPage(), b = await (await visitor(browser, name)).newPage()
  await create(a, 'Aria'); await b.goto('/#/mundo'); await expect(card(b, 'Aria')).toBeVisible({ timeout: 15_000 })
  await c.setOffline(true); await create(a, 'Borin'); await expect(a.locator('.sync')).toBeVisible({ timeout: 15_000 })
  await c.setOffline(false); await expect(card(b, 'Borin')).toBeVisible({ timeout: 25_000 }); await expect(a.locator('.sync')).toHaveCount(0)
  await a.goto('/#/mundo'); await b.goto(`/#/mundo`); await card(b, 'Aria').click(); await expect(b.locator('h1')).toHaveText('Aria')
  await b.getByRole('button', { name: /^Borrar/ }).first().click(); await b.getByRole('button', { name: /personaje y|ficha y sus datos|Sí, borrar/ }).first().click()
  await expect(card(a, 'Aria')).toHaveCount(0, { timeout: 15_000 }); await expect(card(a, 'Borin')).toBeVisible()
  await a.context().close(); await b.context().close()
})

test('dos personas marcan el mapa a la vez', async ({ browser }) => {
  const name = world(), [a, b] = await Promise.all([1, 2].map(async () => { const p = await (await visitor(browser, name)).newPage(); await p.goto('/#/mapa'); await p.waitForFunction(() => document.querySelector('#view') && !document.querySelector('#load'), null, { timeout: 40_000 }); return p }))
  const mark = async (p: Page, n: string, dx: number) => {
    await p.waitForTimeout(700); await p.waitForFunction(() => !document.documentElement.matches(':active-view-transition')); const r = (await p.locator('#view').boundingBox())!
    await p.keyboard.press('m'); await p.mouse.click(r.x + r.width / 2 + dx, r.y + r.height / 2); await p.getByLabel('Nombre del marcador').fill(n); await p.locator('#pOk').click(); await p.keyboard.press('Escape')
  }
  await mark(a, 'Naufragio', -90); await mark(b, 'Tesoro', 90)
  // El mapa abierto de cada uno recoge el marcador del otro sin recargar.
  for (const p of [a, b]) for (const n of ['Naufragio', 'Tesoro']) await expect(p.locator('#mList')).toContainText(n, { timeout: 15_000 })
  for (const p of [a, b]) await p.context().close()
})
