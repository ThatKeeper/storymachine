import { expect, type Page, test } from '@playwright/test'

test.describe.configure({ mode: 'serial' })
let page: Page
const errors: string[] = []
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('/')
})
test.afterAll(() => page.close())
const GROUP: Record<string, string> = { Escritura: 'Historia', Combate: 'Mesa', Dados: 'Mesa', Laboratorio: 'Mesa', Reglas: 'Códice' }
const nav = async (n: string) => {
  const main = page.getByRole('navigation', { name: 'Principal' })
  await main.getByRole('link', { name: GROUP[n] ?? 'Mundo', exact: true }).click()
  await main.locator('li').getByRole('link', { name: n }).click()
}
const btn = (n: string | RegExp) => page.getByRole('button', { name: n, exact: typeof n === 'string' })

test('revisa propuestas del lore y las acepta', async () => {
  await expect(page.getByRole('heading', { name: 'Arkenadia' })).toBeVisible()
  await nav('Bandeja de revisión')
  const card = page.locator('.cards > li').filter({ has: page.getByRole('heading', { name: /^Talah Deidad/ }) })
  await card.getByRole('button', { name: 'Ver origen' }).click()
  await expect(page.getByRole('dialog')).toContainText('Biday')
  await btn('Cerrar').click()
  await card.getByRole('button', { name: 'Canon', exact: true }).click()
  await expect(card).toHaveCount(0)
  await page.getByLabel('Seleccionar todo').check()
  await btn('Aceptar como borrador').click()
  await expect(page.getByText('Todo revisado')).toBeVisible()
})

test('conserva las 18 contradicciones abiertas', async () => {
  await nav('Contradicciones')
  await expect(page.locator('.cards > li.pendiente')).toHaveCount(18)
})

test('un personaje sabe un secreto y otro no', async () => {
  for (const n of ['Aria', 'Borin']) {
    await nav('Fichas'); await btn('Crear ficha').click()
    await page.getByRole('dialog').getByLabel('Nombre').fill(n)
    await page.getByRole('dialog').getByRole('button', { name: 'Crear ficha' }).click()
    await expect(page.getByRole('heading', { name: n })).toBeVisible()
  }
  await nav('Fichas'); await page.getByRole('link', { name: 'Hechos y secretos' }).click()
  await btn('Escribir un hecho').click()
  await page.getByLabel('Qué es lo que se puede saber').fill('El Luxarca conoce la entrada a Darreso')
  await page.getByLabel('Es un secreto').check(); await btn('Guardar hecho').click()
  await nav('Fichas'); await page.getByLabel('Filtrar por nombre').fill('Aria'); await page.locator('.forum a').click()
  await page.getByRole('tab', { name: 'Qué sabe' }).click()
  await expect(page.locator('.k-state')).toHaveText('No lo sabe')
  await btn('Decidir').click(); await page.getByLabel('Cómo lo supo').fill('Leyó el sello'); await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.k-state')).toHaveText('Lo sabe')
  await nav('Fichas'); await page.getByLabel('Filtrar por nombre').fill('Borin'); await page.locator('.forum a').click()
  await page.getByRole('tab', { name: 'Qué sabe' }).click()
  await expect(page.locator('.k-state')).toHaveText('No lo sabe')
})

test('escribe una escena, avisa de la continuidad y sobrevive a recargar', async () => {
  await nav('Escritura'); await btn('Escribir la primera escena').click()
  await page.getByLabel('Texto de la escena').fill('Aria abrió la puerta de arena. '.repeat(160))
  await expect(page.locator('.sheet .saved')).toHaveText('Guardado')
  await page.reload()
  await expect(page.getByLabel('Texto de la escena')).toHaveValue(/Aria abrió/)
  await expect(page.locator('.issues')).toContainText('nombra a Aria')
  await page.getByLabel('Añadir al reparto').selectOption({ label: 'Borin' })
  await page.getByLabel('Personaje', { exact: true }).selectOption({ label: 'Borin' })
  await page.getByLabel('Hecho', { exact: true }).selectOption({ index: 1 })
  await page.locator('.context').getByRole('button', { name: 'Añadir', exact: true }).click()
  await expect(page.locator('.issues .alta')).toContainText('no consta que pueda saberlo')
})

test('reparte el texto para Discord y guarda la aprobación', async () => {
  await btn('Preparar para Discord').click()
  await expect(page.locator('.part')).toHaveCount(3)
  await page.locator('.part').first().getByLabel('Estado').selectOption('aprobado')
  await expect(page.locator('.side')).toContainText('1 de 3 aprobados')
})

test('crea una hoja y la lleva al combate', async () => {
  await nav('Fichas'); await page.getByLabel('Filtrar por nombre').fill('Aria'); await page.locator('.forum a').click()
  await page.getByRole('tab', { name: 'Hoja', exact: true }).click(); await btn('Crear hoja de nivel 0').click()
  await btn('Añadir clase o tier').click(); await page.getByRole('dialog').getByRole('button', { name: /^Guerrero/ }).click()
  await expect(page.locator('.tier')).toHaveCount(1)
  // Solo se ofrecen subclases de su clase principal, y clases principales cada cinco niveles.
  const offer = async (l: number, yes: RegExp[], no: RegExp[]) => {
    await page.getByLabel('Nivel', { exact: true }).fill(String(l)); await page.locator('.path > li').nth(l).locator('.slot').click()
    const d = page.getByRole('dialog'); for (const n of yes) await expect(d.getByRole('button', { name: n }).first()).toBeVisible(); for (const n of no) await expect(d.getByRole('button', { name: n })).toHaveCount(0)
    await d.getByRole('button', { name: 'Cerrar' }).click()
  }
  await offer(1, [/^Borracho/, /^Monje/], [/^Clérigo/, /^Interprete/]); await offer(5, [/^Borracho/, /^Interprete/], [/^Clérigo/])
  await page.getByLabel('Nivel', { exact: true }).fill('0')
  await page.getByLabel('Fuerza base').fill('30')
  await expect(page.locator('.warnings')).toContainText('el nivel 0 da 0')
  await nav('Combate'); await page.getByLabel('Nombre del encuentro').fill('Emboscada'); await btn('Preparar encuentro').click()
  await btn('Añadir combatiente').click()
  await page.getByRole('dialog').getByLabel('Personaje').selectOption({ label: 'Aria' }); await page.getByRole('dialog').getByRole('button', { name: 'Añadir', exact: true }).click()
  await btn('Añadir combatiente').click(); await page.getByRole('dialog').getByLabel('Nombre').fill('Karnífero'); await btn('Añadir al encuentro').click()
  await btn('Tirar iniciativa y empezar').click()
  await btn('Atacar').click()
  await expect(page.locator('.log li').last()).toContainText(/daño|turno|vida/i)
  await btn('Atacar').click()
  await expect(page.locator('.toast:not(.ghost)')).toContainText('acción regular')
  await btn('Deshacer').click()
  await expect(page.locator('.log')).not.toContainText('ataca a')
  await btn('Caminar hacia atrás').click(); await btn('Terminar turno').click()
})

test('dados, laboratorio, reglas y búsqueda', async () => {
  await nav('Dados'); await btn('Tirar').click(); await expect(page.locator('.result output')).toHaveText(/^\d+$/)
  await btn('Superar desafío').click(); await expect(page.locator('.result strong')).toHaveText(/Éxito|Fallo/)
  await nav('Laboratorio'); await btn('Escribir a mano').first().click(); await btn('Escribir a mano').last().click()
  await page.getByLabel('Combates').fill('300'); await btn('Simular').click()
  await expect(page.locator('.lab')).toContainText('de media', { timeout: 40_000 })
  await nav('Reglas'); await page.getByLabel('Puntos por nivel').fill('7'); await btn('Guardar reglas').click()
  await expect(btn('Restaurar originales')).toBeVisible()
  await page.keyboard.press('Control+k'); await page.getByLabel('Buscar en todo el mundo').fill('campeon del acero')
  await page.locator('.search li button').first().click(); await expect(page.getByRole('heading', { name: 'Campeón del Acero' })).toBeVisible()
})

test('razas, bestiario y genética se leen completos', async () => {
  await page.goto('/#/razas'); await expect(page.locator('.forum li')).toHaveCount(17)
  await page.getByRole('link', { name: /^Arachneas/ }).click()
  await expect(page.locator('.bonus')).toContainText('+3Destreza'); await expect(page.locator('.lore h2')).toContainText(['Origen y paradero actual', 'Fisionomía'])
  await page.getByText('Redes sensoras').click(); await expect(page.locator('.build[open]')).toContainText('x3 Tela / x2 Cuero')
  await page.goto('/#/razas/orco-goblino'); await page.getByRole('link', { name: 'Orcos', exact: true }).click(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Orcos')
  await page.goto('/#/bestiario'); await expect(page.locator('.forum > li')).toHaveCount(20); await expect(page.locator('.intro')).toContainText('34 etapas')
  await page.getByRole('group', { name: 'Doma' }).getByRole('button', { name: 'Doma pasiva' }).click(); await expect(page.locator('.post-title').filter({ hasText: 'Gorelith' })).toHaveCount(0)
  await page.locator('.post', { hasText: 'Golgoth' }).first().click(); await page.getByRole('tab', { name: 'Juvenil' }).click()
  await page.getByRole('link', { name: 'GOLGOTH ADULTO' }).click(); await expect(page.getByRole('tab', { name: 'Adulto' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('button', { name: 'Tirar Constitución: 3d20 + 15' }).click(); await expect(page.locator('.toast:not(.ghost)')).toContainText('Constitución de Golgoth')
  await page.goto('/#/genetica'); await expect(page.locator('.forum > li')).toHaveCount(38)
  await page.getByRole('tab', { name: 'Descendencia' }).click(); await expect(page.locator('.lore')).toContainText('Maldito durante la Gestación')
})

test('todas las pantallas cargan sin errores ni desbordes', async () => {
  // Sin fundidos, cada medida es de la pantalla nueva y no de la que se va.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const all = ['inicio', 'personajes', 'personajes/nuevo', 'razas', 'razas/arachneas', 'razas/parcas', 'bestiario', 'bestiario/grifo/2', 'genetica', 'genetica/reglas', 'trabajos', 'trabajos/artesano', 'trabajos/minero', 'catalogo', 'mundo', 'bandeja', 'cronologia', 'contradicciones', 'documentos', 'proximamente', 'escritura', 'discord', 'combate', 'dados', 'clases', 'reglas', 'laboratorio', 'claude', 'ajustes']
  await page.goto('/#/personajes'); const aria = (await page.locator('.cast a', { hasText: 'Aria' }).getAttribute('href'))!.slice(2)
  all.push(aria, `${aria}/obtenido`, `${aria}/trama`, `${aria}/perfil`, `${aria}/sabe`)
  for (const [width, height] of [[1440, 900], [820, 1100], [390, 844]]) {
    await page.setViewportSize({ width, height })
    for (const r of all) {
      await page.goto(`/#/${r}`); await expect(page.locator(`main[data-vista="${r.split('/')[0]}"] h1`).first()).toBeVisible(); await expect(page.locator('main .cargando')).toHaveCount(0)
      expect(await page.evaluate(() => { const m = document.querySelector('main')!; return document.documentElement.scrollWidth <= innerWidth && m.scrollWidth <= m.clientWidth }), `${width}/${r} desborda`).toBe(true)
    }
  }
  expect(errors).toEqual([])
})
