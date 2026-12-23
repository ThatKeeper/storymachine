import { expect, type Page, test } from '@playwright/test'

const ready = (page: Page) => page.waitForFunction(() => document.querySelector('#view') && !document.querySelector('#load'), null, { timeout: 45_000 })
/** Toca el mapa en coordenadas del mundo, con todo el mapa a la vista. */
async function touch(page: Page, x: number, y: number) {
  // La transición entre pantallas no deja pasar los toques, y en una máquina lenta dura más de un segundo.
  await page.waitForTimeout(700); await page.waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
  const b = (await page.locator('#view').boundingBox())!, s = Math.min(b.width / 2400, b.height / 1848) * .95
  await page.mouse.click(b.x + (b.width - 2400 * s) / 2 + x * s, b.y + (b.height - 1848 * s) / 2 + y * s)
}
test('el mapa y las fichas de lugar son lo mismo', async ({ page }) => {
  test.setTimeout(48_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('/#/ubicaciones'); await expect(page.getByRole('button', { name: 'Todo 75' })).toBeVisible()
  await page.getByRole('button', { name: 'Reino o región', exact: true }).click(); await expect(page.locator('.forum li')).toHaveCount(21); await expect(page.locator('.crop').first()).toBeVisible()
  await page.getByRole('link', { name: 'Abrir el mapa' }).click(); await ready(page)
  // Tocar un nombre abre su tarjeta y de ahí su ficha.
  await touch(page, 2112, 527); await page.getByRole('complementary', { name: 'Quizu' }).getByRole('link', { name: 'Abrir ficha' }).click()
  await expect(page.locator('.on-map')).toContainText('Reino o región. Cerca:')
  // El nombre de la ficha es el del mapa, y al revés.
  await page.getByLabel('Nombre', { exact: true }).fill('Quizú Alto'); await expect(page.locator('.saved')).toHaveText('Guardado')
  await page.goto('/#/mapa'); await page.locator('#view').waitFor(); await touch(page, 2112, 527); await expect(page.getByRole('complementary', { name: 'Quizú Alto' })).toBeVisible()
  await page.keyboard.press('e'); await touch(page, 2112, 527); await page.getByLabel('Texto de la etiqueta').fill('Quizu'); await page.locator('#lOk').click()
  await page.waitForTimeout(1100); await page.keyboard.press('e')
  // Un marcador se guarda con el mundo.
  await page.keyboard.press('m'); await touch(page, 1200, 1500); await page.getByLabel('Nombre del marcador').fill('Naufragio'); await page.locator('#pOk').click(); await page.keyboard.press('Escape'); await page.waitForTimeout(700)
  // Un lugar propio se sitúa tocando el mapa.
  await page.goto('/#/ubicaciones'); await page.getByRole('button', { name: 'Crear ubicación' }).click()
  const d = page.getByRole('dialog'); await d.getByLabel('Nombre').fill('Puerto Hondo'); await d.getByRole('button', { name: 'Crear ubicación' }).click()
  await page.getByRole('link', { name: 'Colocar en el mapa' }).click(); await expect(page.getByText('Toca en el mapa dónde está')).toBeVisible(); await touch(page, 1300, 1300)
  await expect(page.getByText('Toca en el mapa dónde está')).toHaveCount(0)
  await page.reload(); await ready(page); await page.locator('#mnu').click(); await page.getByRole('tab', { name: 'Marcas' }).click(); await expect(page.locator('#mList')).toContainText('Naufragio')
  await page.goto('/#/ubicaciones'); await expect(page.getByRole('button', { name: 'Todo 76' })).toBeVisible(); await page.getByLabel('Filtrar por nombre').fill('quizu'); await expect(page.locator('.post-title')).toHaveText('Quizu')
  await page.getByLabel('Filtrar por nombre').fill('hondo'); await page.locator('.forum a.post').click(); await expect(page.locator('.on-map .crop')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/#/mapa'); await expect(page.locator('#view')).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(errors).toEqual([])
})
