import { expect, test } from '@playwright/test'

test('personajes contra criaturas, en autocacería o en normal, y con varios tamaños', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#/mundo'); await page.getByRole('button', { name: 'Crear ficha' }).first().click()
  const d = page.getByRole('dialog'); await d.getByLabel('Nombre').fill('Bran'); await d.getByRole('button', { name: 'Crear ficha' }).click()
  await expect(page).toHaveURL(/personajes\//); await page.goto(`${page.url()}/obtenido`)
  await page.getByRole('button', { name: 'Crear hoja de nivel 0' }).click(); await expect(page.getByRole('button', { name: 'Crear hoja de nivel 0' })).toHaveCount(0)
  await page.goto('/#/laboratorio')
  const a = page.getByRole('region', { name: 'Aliados' }), b = page.getByRole('region', { name: 'Enemigos' }), run = page.getByRole('button', { name: /^Simular/ })
  await expect(run).toBeDisabled()
  await a.getByLabel('Añadir personaje').selectOption({ label: 'Bran' }); await expect(a.getByRole('heading', { name: 'Bran' })).toBeVisible()
  await b.getByLabel('Añadir criatura').selectOption({ label: 'Salamandras (Juvenil), media' })
  await expect(b.getByRole('button', { name: 'Autocacería' })).toHaveAttribute('aria-pressed', 'true')
  await b.getByText(/habilidades en juego/).click(); await expect(b.locator('.moves')).toContainText('otro dado igual')
  // Un personaje contra dos, tres y cuatro.
  await b.getByLabel('Cantidad').fill('2'); await b.getByLabel('Hasta', { exact: true }).fill('4'); await page.getByLabel('Combates').fill('200')
  await run.click(); await expect(page.locator('.lab-sizes tbody tr')).toHaveCount(3)
  await page.getByRole('button', { name: '1 contra 3' }).click(); await expect(page.locator('.lab-who')).toContainText('Salamandras ×3')
  await expect(page.locator('.lab-used')).toContainText('1d2 de autocacería')
  // En normal no se tira el 1d2.
  await b.getByRole('button', { name: 'Normal' }).click(); await b.getByLabel('Hasta', { exact: true }).fill('2'); await run.click()
  await expect(page.locator('.lab-sizes')).toHaveCount(0); await expect(page.locator('.lab-used')).not.toContainText('autocacería')
  // Dos personajes contra tres criaturas de dos especies.
  await a.getByRole('button', { name: 'Escribir a mano' }).click(); await b.getByLabel('Añadir criatura').selectOption({ label: 'Termiseks (Soldado), media' })
  await expect(page.getByText('2 contra 3')).toBeVisible(); await run.click(); await expect(page.locator('.lab-who tbody tr')).toHaveCount(4)
  await page.getByText('Ver un combate corriente paso a paso').click(); await expect(page.locator('.lab-log li.round').first()).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(errors).toEqual([])
})

test('los réquiems que lleva y su mejor estadística cuentan en el laboratorio', async ({ page }) => {
  await page.goto('/#/mundo'); await page.getByRole('button', { name: 'Crear ficha' }).first().click()
  const d = page.getByRole('dialog'); await d.getByLabel('Nombre').fill('Cantor'); await d.getByRole('button', { name: 'Crear ficha' }).click()
  await expect(page).toHaveURL(/personajes\//); const url = page.url(); await page.goto(`${url}/obtenido`)
  await page.getByRole('button', { name: 'Crear hoja de nivel 0' }).click(); await page.getByRole('button', { name: 'Añadir réquiem' }).click()
  await page.getByRole('button', { name: 'Añadir Auryl' }).click(); await page.getByRole('button', { name: 'Añadir Lenia' }).click(); await page.keyboard.press('Escape')
  for (const left of [1, 0]) { await page.getByRole('button', { name: 'Llevar', exact: true }).first().click(); await expect(page.getByRole('button', { name: 'Llevar', exact: true })).toHaveCount(left) }
  await page.goto('/#/laboratorio')
  const a = page.getByRole('region', { name: 'Aliados' })
  await a.getByLabel('Añadir personaje').selectOption({ label: 'Cantor' }); await a.getByText(/habilidades en juego/).click()
  await expect(a.locator('.moves')).toContainText('para un aliado o él mismo'); await expect(a.getByRole('checkbox', { name: /Auryl/ })).toBeChecked()
  await page.getByRole('region', { name: 'Enemigos' }).getByRole('button', { name: 'Escribir a mano' }).click()
  await page.getByLabel('Combates').fill('100'); await page.getByRole('button', { name: /^Simular/ }).click()
  await expect(page.locator('.lab-used')).toContainText('Auryl'); await expect(page.locator('.lab-used')).toContainText('Golpes de')
})

test('el sigilo se puede usar, y depende del lugar', async ({ page }) => {
  await page.goto('/#/laboratorio')
  const a = page.getByRole('region', { name: 'Aliados' }), b = page.getByRole('region', { name: 'Enemigos' }), used = page.locator('.lab-used')
  await a.getByRole('button', { name: 'Escribir a mano' }).click()
  await b.getByLabel('Añadir criatura').selectOption({ label: 'Golgoth (Adulto), alta' })
  await a.getByText(/habilidades en juego/).click(); await expect(a.getByRole('checkbox', { name: /Entrar en Sigilo/ })).not.toBeChecked()
  await page.getByLabel('Combates').fill('100'); await page.getByRole('button', { name: /^Simular/ }).click()
  await expect(used).toContainText('Entrar en Sigilo'); await expect(used).toContainText('Detectar Sigilo')
  await page.getByLabel('Escondites').selectOption('0'); await page.getByRole('button', { name: /^Simular/ }).click()
  await expect(used).not.toContainText('Entrar en Sigilo')
  await page.setViewportSize({ width: 390, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
