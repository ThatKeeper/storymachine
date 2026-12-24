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
  await expect(page.locator('.lab-pair')).toContainText('1d2 de autocacería')
  // En normal no se tira el 1d2.
  await b.getByRole('button', { name: 'Normal' }).click(); await b.getByLabel('Hasta', { exact: true }).fill('2'); await run.click()
  await expect(page.locator('.lab-sizes')).toHaveCount(0); await expect(page.locator('.lab-pair')).not.toContainText('autocacería')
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
  await expect(a.locator('.moves').first()).toContainText('para un aliado o él mismo'); await expect(a.getByRole('checkbox', { name: /Auryl/ })).toBeChecked()
  await page.getByRole('region', { name: 'Enemigos' }).getByRole('button', { name: 'Escribir a mano' }).click()
  await page.getByLabel('Combates').fill('100'); await page.getByRole('button', { name: /^Simular/ }).click()
  await expect(page.locator('.lab-pair')).toContainText('Auryl'); await expect(page.locator('.lab-pair')).toContainText('Golpes de')
})

test('el sigilo se puede usar, y depende del lugar', async ({ page }) => {
  await page.goto('/#/laboratorio')
  const a = page.getByRole('region', { name: 'Aliados' }), b = page.getByRole('region', { name: 'Enemigos' }), used = page.locator('.lab-pair')
  await a.getByRole('button', { name: 'Escribir a mano' }).click()
  await b.getByLabel('Añadir criatura').selectOption({ label: 'Golgoth (Adulto), alta' })
  await a.getByText(/habilidades en juego/).click(); await expect(a.getByRole('checkbox', { name: /Entrar en Sigilo/ })).not.toBeChecked()
  await page.getByLabel('Combates').fill('100'); await page.getByRole('button', { name: /^Simular/ }).click()
  await expect(used).toContainText('Entrar en Sigilo'); await expect(used).toContainText('Detectar Sigilo')
  await page.getByLabel('Escondites').selectOption('0'); await page.getByRole('button', { name: /^Simular/ }).click()
  await expect(used).not.toContainText('Entrar en Sigilo')
  await page.setViewportSize({ width: 390, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('el dado final sale del equipo y cada uno se comporta como se le pide', async ({ page }) => {
  await page.goto('/#/mundo'); await page.getByRole('button', { name: 'Crear ficha' }).first().click()
  const d = page.getByRole('dialog'); await d.getByLabel('Nombre').fill('Nara'); await d.getByRole('button', { name: 'Crear ficha' }).click()
  await expect(page).toHaveURL(/personajes\//); await page.goto(`${page.url()}/obtenido`)
  await page.getByRole('button', { name: 'Crear hoja de nivel 0' }).click(); await expect(page.getByRole('button', { name: 'Crear hoja de nivel 0' })).toHaveCount(0)
  await page.goto('/#/laboratorio')
  const a = page.getByRole('region', { name: 'Aliados' }), b = page.getByRole('region', { name: 'Enemigos' }), run = page.getByRole('button', { name: /^Simular/ })
  await a.getByLabel('Añadir personaje').selectOption({ label: 'Nara' }); await a.getByText('Dado final').click()
  const dice = a.locator('.lab-dice li', { hasText: 'Defensa' }).locator('b'); await expect(dice).toHaveText(/^\d*d\d+/); const before = (await dice.textContent())!
  // Lo que come suma a su dado, y se dice de dónde sale.
  await a.getByLabel('Ha comido').selectOption('Conserva de carnes y frutas'); await expect(dice).toHaveText(`${before.replace(/\+\d+$/, '')}+${+(/\+(\d+)$/.exec(before)?.[1] ?? 0) + 5}`)
  await expect(a.locator('.lab-dice')).toContainText('+5 Conserva de carnes y frutas')
  // Su vida sale solo de la estadística: 3d25+10 de Constitución son 25 × 5.
  await b.getByLabel('Añadir criatura').selectOption({ label: 'Corta-Nubes (Adulto), alta' }); await expect(b.getByLabel('Vida')).toHaveValue('125'); await b.getByRole('button', { name: 'Quitar' }).click()
  // Una criatura no esquiva por su cuenta; se le puede pedir.
  await b.getByLabel('Añadir criatura').selectOption({ label: 'Salamandras (Juvenil), media' })
  await page.getByLabel('Combates').fill('150'); await run.click()
  const dodge = page.locator('.lab-who tbody tr.side-B td').nth(6); await expect(dodge).toHaveText('0')
  await b.getByText('Cómo se comporta').click(); await b.getByLabel('Esquivar').selectOption('siempre'); await run.click(); await expect(dodge).not.toHaveText('0')
  await expect(page.locator('.lab .was')).toBeVisible(); await expect(page.locator('.life svg')).toBeVisible()
  // Lo elegido sigue ahí al volver a abrir la página.
  await page.reload(); await expect(b.getByText('Cómo se comporta, 1 cambio')).toBeVisible()
  await run.click(); await page.getByRole('button', { name: 'Medir' }).click(); await expect(page.locator('.diverge li').first()).toBeVisible(); await expect(page.getByRole('button', { name: 'Medir' })).toBeVisible({ timeout: 40_000 })
  // Los Sabuesos solo ganan su dado extra contra quien se marque.
  await b.getByRole('button', { name: 'Quitar' }).click(); await b.getByLabel('Añadir criatura').selectOption({ label: 'Sabuesos Entrópicos (Adulto), alta' }); await b.getByText('Cómo se comporta', { exact: true }).click()
  await b.getByLabel('Pacto Quebrado', { exact: true }).selectOption({ label: 'Nara' }); await page.getByLabel('Combates', { exact: true }).fill('100'); await run.click()
  await page.getByText('Ver un combate corriente').click(); await expect(page.locator('.lab-log')).toContainText('persigue a Nara: Pacto Quebrado')
})
