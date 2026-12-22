import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const card = readFileSync(new URL('./ocarina.txt', import.meta.url), 'utf8')

test('pega una ficha de Discord, la equipa y forja una armadura', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#/mundo')
  await page.getByRole('button', { name: 'Crear ficha' }).first().click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Nombre').fill('Lira'); await d.getByLabel(/Tipo|Clase/).first().selectOption({ label: 'Personaje' }).catch(() => {})
  await d.getByRole('button', { name: 'Crear ficha' }).click()
  await expect(page.locator('h1')).toHaveText('Lira')
  const url = page.url().replace(/\/(hoja|obtenido)$/, '')
  await page.goto(`${url}/obtenido`)
  await page.getByRole('button', { name: 'Crear hoja de nivel 0' }).click()

  // La plantilla del servidor se lee entera, sin escribir nada.
  await page.getByRole('button', { name: 'Pegar ficha de Discord' }).click()
  await d.getByLabel('Ficha').fill('Hola a todos'); await expect(d.getByRole('alert')).toContainText('No encuentro ninguna ficha')
  await d.getByLabel('Ficha').fill(card)
  const seen = d.locator('.post')
  await expect(seen.locator('.post-title')).toHaveText('Ocarina del Bosque'); await expect(seen.locator('.tags')).toHaveText('ÉpicoMusical (Aereofono)')
  await expect(seen.locator('.gear-sum')).toHaveText('+3 Carisma, +1d5 Carisma'); await expect(seen).toContainText('se aplica a mano')
  await d.getByLabel('Poner foto a Ocarina del Bosque').setInputFiles({ name: 'ocarina.png', mimeType: 'image/png', buffer: await page.screenshot() })
  await expect(seen.locator('img')).toBeVisible()
  await d.getByRole('button', { name: 'Añadir pieza' }).click()
  const oca = page.locator('.post.worn', { hasText: 'Ocarina del Bosque' })
  await expect(oca.locator('img')).toBeVisible(); await expect(oca.getByRole('button', { name: /^Tirar/ })).toHaveText('2d5+3')
  await oca.getByRole('button', { name: /^Tirar/ }).click(); await expect(page.locator('.toast, [role=status]').filter({ hasText: 'de daño Normal' })).toBeVisible()
  await oca.getByRole('button', { name: /^Copiar/ }).click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  for (const x of ['Ocarina del Bosque', 'Épica +3 a carisma', '**Auralyx** ``Al sanar a alguien', '1489797308202618921']) expect(copied).toContain(x)

  // El asistente deduce la tirada y los minerales del tipo elegido.
  await page.getByRole('button', { name: 'Crear armadura' }).click()
  await d.getByLabel('Nombre').fill('Coraza de Humbra'); await d.getByLabel('Tipo', { exact: true }).selectOption('pesada-fue')
  await d.getByRole('button', { name: 'Raro +2' }).click(); await d.getByLabel('Mejoras del yunque').fill('1')
  await d.getByLabel('Ranura 1').selectOption({ label: 'Hierro: +1 a constitución' }); await d.getByLabel('Ranura 2').selectOption('propio')
  await d.getByLabel('Efecto 2').fill('Aumenta la vida máxima en +10 puntos')
  await expect(d.locator('.gear-roll')).toHaveText('1d5+1d2+4'); await expect(d.locator('.gear-out .gear-sum')).toHaveText('+½ Fuerza, +4 Constitución, +10 de vida, −5 al daño recibido')
  await d.getByLabel('La lleva puesta').check(); await d.getByRole('button', { name: 'Guardar pieza' }).click()
  await expect(page.locator('.post.worn')).toHaveCount(2)

  // Con un arma a dos manos, otra arma avisa pero no se bloquea.
  await page.getByRole('button', { name: 'Crear arma', exact: true }).click()
  await d.getByLabel('Nombre').fill('Daga'); await d.getByLabel('Tipo', { exact: true }).selectOption('inteligencia'); await d.getByRole('button', { name: 'Guardar pieza' }).click()
  await page.getByRole('button', { name: 'Ponerse Daga' }).click()
  await expect(page.locator('.warnings')).toContainText('Ocarina del Bosque es a dos manos')
  await page.getByRole('button', { name: 'Quitarse Daga' }).click(); await expect(page.locator('.warnings')).toHaveCount(0)

  await expect(page.locator('.tab-body .saved').first()).toHaveText('Guardado'); await page.goto(url); await page.reload()
  await expect(page.locator('.attrs li', { hasText: 'Carisma' }).locator('.die')).toHaveText('1d5+3+1d5'); await expect(page.locator('.hero-level')).toContainText('35 de vida')
  await expect(page.locator('.worn-list li')).toHaveCount(2)
  const final = (n: string) => page.locator('.final li').filter({ has: page.getByRole('heading', { name: n, exact: true }) })
  await expect(final('Carisma')).toContainText('2d5+3De 5 a 13+3 Ocarina del Bosque, +1d5 Ocarina del Bosque'); await expect(final('Fuerza')).toContainText('1d5De 1 a 5Solo la base')
  await expect(final('Atacar con Ocarina del Bosque')).toContainText('Daño Normal'); await expect(final('Defender')).toContainText('1d5+1d2+4De 6 a 11Coraza de Humbra + mitad de Fuerza (1d2). Además resta 5 al daño recibido')

  await page.goto('/#/combate'); await page.getByLabel('Nombre del encuentro').fill('Claro'); await page.getByRole('button', { name: 'Preparar encuentro' }).click()
  for (const side of ['A', 'B']) { await page.getByRole('button', { name: 'Añadir combatiente' }).click(); await d.getByLabel('Personaje').selectOption({ label: 'Lira' }); await d.getByLabel('Bando').first().selectOption(side); await d.getByRole('button', { name: 'Añadir', exact: true }).click() }
  await page.getByRole('button', { name: /^Tirar iniciativa/ }).click()
  await page.getByLabel('Arma', { exact: true }).selectOption('Ocarina del Bosque'); await expect(page.getByLabel('Atacar con')).toHaveValue('Carisma')
  await page.getByRole('button', { name: 'Atacar', exact: true }).click(); await expect(page.locator('.log')).toContainText('con Carisma (Normal)')

  // «+1d5» en un arma se tira, y las pasivas que siempre cuentan entran en el dado final.
  await page.goto(url); await page.getByRole('button', { name: 'Elegir clase inicial' }).click(); await d.getByLabel('Filtrar clases').fill('Guerrero: '); await d.getByLabel('Filtrar clases').fill('Guerrero'); await d.getByRole('button', { name: /^Guerrero: Poder Marcial/ }).click()
  await expect(final('Fuerza')).toContainText('2d5De 2 a 10+1d5 Guerrero')
  await page.goto(`${url}/obtenido`); await page.getByRole('button', { name: 'Crear arma', exact: true }).click()
  await d.getByLabel('Nombre').fill('Hacha'); await d.getByLabel('Tipo', { exact: true }).selectOption('fuerza'); await d.getByLabel('Ranura 1').selectOption('propio'); await d.getByLabel('Efecto 1').fill('+1d5 al arma')
  await expect(d.locator('.gear-roll')).toHaveText('3d5+1'); await expect(d.locator('.gear-out .gear-sum')).toHaveText('+1 Fuerza, +1d5 al atacar')
  await d.getByRole('button', { name: 'Guardar pieza' }).click()

  // Una joya no dice a qué suma: se elige al importarla y se cambia después desde su tarjeta.
  await page.getByRole('button', { name: 'Pegar ficha de Discord' }).click(); await d.getByLabel('Ficha').fill('Nombre: Anillo\nTipo de Arma: Joyería\nCalidad: Épica')
  await expect(d.locator('.post')).toContainText('elige a qué estadística'); await d.getByLabel('El +3 de su calidad suma a').selectOption('Destreza'); await expect(d.locator('.gear-sum')).toHaveText('+3 Destreza')
  await d.getByRole('button', { name: 'Añadir pieza' }).click()
  const ring = page.locator('.post.worn', { hasText: 'Anillo' }); await ring.getByLabel('El +3 de su calidad suma a').selectOption('Arcano'); await expect(ring.locator('.gear-sum')).toHaveText('+3 Arcano')
  await page.goto(url); await expect(final('Arcano')).toContainText('1d5+3'); await expect(final('Constitución')).toContainText('Vida 35: 5 × 5 +10 del equipo')

  // Vida y mitad de otra estadística, escritas como en el servidor o elegidas a mano.
  await page.goto(`${url}/obtenido`); await page.getByRole('button', { name: 'Pegar ficha de Discord' }).click()
  await d.getByLabel('Ficha').fill('Nombre: Placas\nTipo de Arma: Cons + 1/2 Fuerza\nCalidad: Común\nMinerales\n- **Lissandrita** `+10 vida`'); await expect(d.locator('.gear-sum')).toHaveText('+½ Fuerza, +1 Constitución, +10 de vida, −5 al daño recibido')
  await d.getByLabel('Segunda estadística, suma la mitad').selectOption('Carisma'); await expect(d.locator('.gear-sum')).toContainText('+½ Carisma')
  await d.getByRole('button', { name: 'Añadir pieza' }).click(); await page.goto(url)
  await expect(final('Defender')).toContainText('Placas + mitad de Carisma (1d2)'); await expect(page.locator('.hero-level')).toContainText('35 de vida')
  expect(errors).toEqual([])
})
