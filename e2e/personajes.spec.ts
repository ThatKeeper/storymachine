import { expect, type Page, test } from '@playwright/test'

const next = (page: Page) => page.locator('.forge-bar .primary').click()
const tile = (page: Page, t: string) => page.locator('.tile', { hasText: t })
const saved = (page: Page) => expect(page.locator('aside.block-form .saved')).toHaveText('Guardado')
const mid = async (l: ReturnType<Page['locator']>) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y); await page.mouse.down()
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 }); await page.mouse.move(to.x, to.y, { steps: 4 }); await page.mouse.up()
}

test('crea un personaje con la ficha completa', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#/personajes/nuevo')
  await page.getByLabel('Nombre').fill('Aria Velmont'); await page.getByLabel('Edad').fill('27'); await page.getByLabel('Trabajo').fill('Cartógrafa'); await page.getByRole('button', { name: /^Añadir Cartógrafa/ }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'retrato.png', mimeType: 'image/png', buffer: await page.screenshot() })
  await expect(page.getByAltText(/Retrato/)).toHaveAttribute('src', /^data:image\/webp/)
  await next(page)
  await page.getByRole('group', { name: 'Razas' }).getByRole('button', { name: /^Asmana/ }).click()
  await page.getByLabel('+3 Arcano o Carisma.').selectOption('Arcano')
  // La segunda elección no puede repetir la primera.
  await expect(page.locator('.picks select').nth(1).locator('option')).toHaveCount(6)
  await page.locator('.picks select').nth(1).selectOption('Fuerza')
  await next(page); await page.getByRole('button', { name: /^Guerrero/ }).click()
  await next(page); await page.getByRole('button', { name: /Dotado/ }).click()
  await page.getByRole('button', { name: /Disfunción Arcana/ }).click()
  await expect(page.locator('.warnings')).toContainText('se anulan en Arcano')
  await page.getByRole('button', { name: /Disfunción Arcana/ }).click()
  await expect(page.locator('.balance-pr b').first()).toHaveText('−1')
  // El borrador sobrevive a una recarga.
  await page.reload(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aria Velmont')
  await page.getByRole('button', { name: 'Ficha', exact: true }).click()
  await page.getByRole('button', { name: 'Crear personaje' }).click()
  await expect(page.locator('.hero')).toContainText('Asmana, Guerrero, Cartógrafa')
  await expect(page.getByLabel('Tirar 1d5+8 de Arcano')).toBeVisible(); await expect(page.getByLabel('Tirar 2d5+2 de Fuerza')).toBeVisible()
  await page.getByLabel('Nivel').fill('1'); await page.getByLabel('Añadir un punto a Fuerza').click()
  await expect(page.locator('.points')).toContainText('5 puntos por repartir')
  // Los puntos de nivel agrandan el dado; los bonos siguen aparte.
  await page.getByLabel('Tirar 1d6+1d5+2 de Fuerza').click(); await expect(page.locator('.toast:not(.ghost)')).toContainText('1d6+1d5+2')
  await page.getByRole('tab', { name: 'Obtenido' }).click(); await page.getByLabel('Hueco 1').fill('Brújula rota'); await expect(page.locator('.sheet-top .saved')).toHaveText('Guardado')
  await page.getByRole('button', { name: 'Preparar para Discord' }).click()
  await expect(page.locator('.part').first()).toContainText('FICHA DE PERSONAJE'); await expect(page.locator('main')).toContainText('Brújula rota (1)')
  await page.goto('/#/personajes'); await expect(page.locator('.cast li').first()).toContainText('Nivel 1, 25 de vida')
  expect(errors).toEqual([])
})

test('la trama se arrastra, se ramifica y se deshace', async ({ page }) => {
  await page.goto('/#/personajes/nuevo'); await page.getByLabel('Nombre').fill('Borin')
  await page.getByRole('button', { name: 'Ficha', exact: true }).click(); await page.getByRole('button', { name: 'Crear personaje' }).click()
  await page.getByRole('tab', { name: 'Trama' }).click()
  await expect(tile(page, 'Origen de Borin')).toBeVisible(); await page.waitForTimeout(600)

  // Mover un bloque.
  const a = await mid(tile(page, 'Origen de Borin'))
  await drag(page, a, { x: a.x + 60, y: a.y + 90 })
  await expect(tile(page, 'Origen')).toHaveAttribute('style', /translate\(60px, 90px\)/)
  await expect(page.locator('aside.block-form')).toHaveCount(0)

  // Tirar del rombo hasta un hueco crea el bloque siguiente, ya unido.
  const p = await mid(tile(page, 'Origen').locator('.port'))
  await drag(page, p, { x: p.x + 160, y: p.y - 60 })
  await expect(page.locator('.tile')).toHaveCount(2); await expect(page.locator('.wire')).toHaveCount(1)
  await page.getByLabel('Título del bloque').fill('Pierde la forja'); await saved(page)
  // Pulsarlo abre otra rama; arrastrarlo a un bloque los une.
  await page.waitForTimeout(400); await tile(page, 'Origen').locator('.port').click()
  await expect(page.locator('.tile')).toHaveCount(3); await page.getByLabel('Título del bloque').fill('Se queda en casa'); await saved(page)
  await page.getByRole('button', { name: 'Ver todo' }).click(); await page.waitForTimeout(600)
  await drag(page, await mid(tile(page, 'Pierde la forja').locator('.port')), await mid(tile(page, 'Se queda en casa')))
  await expect(page.locator('.wire')).toHaveCount(3)
  await drag(page, await mid(tile(page, 'Se queda en casa').locator('.port')), await mid(tile(page, 'Origen')))
  await expect(page.locator('.toast:not(.ghost)')).toContainText('sobre sí misma')

  // Traer un bloque nuevo desde la bandeja, moverlo con el teclado, y ordenar.
  const c = (await page.locator('.canvas').boundingBox())!
  await drag(page, await mid(page.getByRole('button', { name: 'Final', exact: true })), { x: c.x + c.width / 2, y: c.y + c.height - 130 })
  await expect(tile(page, 'Final posible')).toBeVisible()
  const at = await tile(page, 'Final posible').getAttribute('style')
  await tile(page, 'Final posible').focus(); await page.keyboard.press('ArrowRight')
  await expect(tile(page, 'Final posible')).not.toHaveAttribute('style', at!)
  await page.getByRole('button', { name: 'Ordenar' }).click(); await expect(tile(page, 'Origen')).toHaveAttribute('style', /translate\(0px/)

  // Todo sigue ahí al recargar. Borrar un bloque se deshace con sus uniones.
  await page.waitForTimeout(700); await page.reload(); await expect(page.locator('.tile')).toHaveCount(4); await expect(page.locator('.wire')).toHaveCount(3)
  await tile(page, 'Pierde la forja').click(); await page.getByRole('button', { name: 'Llevar a la cronología' }).click(); await expect(page.getByText('Está en la cronología')).toBeVisible()
  await page.getByRole('button', { name: 'Borrar bloque', exact: true }).click(); await page.getByRole('button', { name: 'Borrar bloque y sus uniones' }).click()
  await expect(page.locator('.tile:not(.ghost)')).toHaveCount(3); await expect(page.locator('.wire')).toHaveCount(1)
  await page.locator('body').press('Control+z'); await expect(page.locator('.tile:not(.ghost)')).toHaveCount(4); await expect(page.locator('.wire')).toHaveCount(3)
})

test('las salidas se animan y no dejan restos; sin movimiento, nada se anima', async ({ page }) => {
  await page.goto('/#/mundo')
  const close = async () => {
    await page.locator('header').getByRole('button', { name: 'Crear ficha' }).click(); await expect(page.getByRole('dialog')).toBeVisible()
    await page.evaluate(() => { const w = window as unknown as { ghosts: number }; w.ghosts = 0; new MutationObserver((m) => m.forEach((x) => x.addedNodes.forEach((n) => { if ((n as Element).classList?.contains('ghost')) w.ghosts++ }))).observe(document.body, { childList: true }) })
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(page.locator('.ghost')).toHaveCount(0)
    return page.evaluate(() => (window as unknown as { ghosts: number }).ghosts)
  }
  expect(await close()).toBe(1)
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload()
  expect(await close()).toBe(0)
  await page.goto('/#/razas'); await expect(page.locator('.forum li')).toHaveCount(17)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

test('los del lore se leen aparte y a los tuyos se les añade lo que consiguen', async ({ page }) => {
  await page.goto('/#/bandeja'); await page.getByLabel('Seleccionar todo').check(); await page.getByRole('button', { name: 'Aceptar como canon' }).click()
  await page.goto('/#/personajes'); await expect(page.locator('.lore-cast li')).toHaveCount(6); await expect(page.getByText('Aún no has creado a nadie')).toBeVisible()
  await page.locator('.lore-cast a', { hasText: 'Vargus' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vargus'); await expect(page.locator('main')).toContainText('tela carmesí'); await expect(page.getByRole('tab')).toHaveCount(0)

  await page.goto('/#/personajes/nuevo'); await page.getByLabel('Nombre').fill('Nadir')
  await page.getByLabel('Trabajo').fill('arte'); await page.getByRole('button', { name: /^Artesano/ }).click(); await page.getByRole('button', { name: 'Tier 2 de Artesano' }).click()
  await expect(page.locator('.job-held')).toContainText('Artesano respetado')
  await page.getByRole('button', { name: 'Ficha', exact: true }).click(); await page.getByRole('button', { name: 'Crear personaje' }).click()
  await expect(page.locator('.hero')).toContainText('Artesano T2')

  await page.getByRole('tab', { name: 'Obtenido' }).click()
  await page.getByRole('button', { name: 'Añadir objeto' }).click(); await page.getByLabel('Buscar en el catálogo').fill('catalejo'); await page.getByRole('button', { name: 'Añadir Catalejo' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click(); await expect(page.getByLabel('Hueco 1', { exact: true })).toHaveValue('Catalejo')
  await page.getByRole('button', { name: 'Detalles de Catalejo' }).click(); await expect(page.getByRole('dialog')).toContainText('2 Metal + 1 Cuero + 1 Piedra')
  await page.getByRole('dialog').getByLabel('Destreza').fill('2'); await page.getByLabel('Lo lleva puesto').check(); await page.getByRole('button', { name: 'Guardar objeto' }).click()
  await page.getByRole('button', { name: 'Añadir escaramuza' }).click(); await page.getByRole('button', { name: 'Añadir Abrelatas' }).click(); await expect(page.getByRole('button', { name: 'Añadir Abrelatas' })).toBeDisabled()
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click(); await expect(page.locator('.warnings')).toContainText('piden la clase Errante')
  await page.getByRole('button', { name: 'Añadir magia' }).click(); await page.getByRole('dialog').getByLabel('Nombre').fill('Brasa'); await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await page.locator('.post', { hasText: 'Brasa' }).getByRole('button', { name: 'Preparar' }).click(); await expect(page.locator('main')).toContainText('Chispa 1/1')
  await expect(page.locator('.sheet-top .saved')).toHaveText('Guardado'); await page.reload(); await expect(page.locator('.post', { hasText: 'Abrelatas' })).toBeVisible()
  await page.getByRole('tab', { name: 'Hoja' }).click(); await expect(page.getByLabel('Tirar 1d5+2 de Destreza')).toBeVisible(); await expect(page.locator('.attrs')).toContainText('+2 objetos')
})

const shot = async (page: Page, n: string) => ({ name: n, mimeType: 'image/png', buffer: await page.screenshot() })
const key = async (page: Page) => { await page.getByLabel('Clave', { exact: true }).fill('clave-de-prueba'); await page.getByRole('button', { name: 'Usar clave' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }

test('las fotos de las entradas las ve todo el que entra y solo la clave las cambia', async ({ page, browser }) => {
  await page.goto('/#/razas/arachneas'); await page.getByRole('button', { name: 'Añadir fotos' }).click()
  await page.getByLabel('Clave', { exact: true }).fill('mala'); await page.getByRole('button', { name: 'Usar clave' }).click(); await expect(page.getByRole('alert')).toContainText('no es correcta'); await key(page)
  const input = page.getByLabel('Añadir fotos de Arachneas')
  await input.setInputFiles([await shot(page, 'una.png'), await shot(page, 'dos.png')]); await expect(page.locator('.photos img')).toHaveCount(2)
  await expect(page.locator('.cover img')).toHaveAttribute('src', /^\/fotos\/.*\.webp$/); expect(await page.locator('.cover img').evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBe(1400)
  await input.setInputFiles({ name: 'no.png', mimeType: 'image/png', buffer: Buffer.from('nada') }); await expect(page.locator('.toast:not(.ghost)')).toContainText('No se pudo leer no.png')
  const second = await page.locator('.shots img').getAttribute('src')
  await page.getByLabel('Ampliar la foto 2').click(); await page.getByRole('button', { name: 'Usar de portada' }).click(); await expect(page.getByRole('dialog')).toContainText('foto 1 de 2'); await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()
  // Desde la propia tarjeta del foro, sin abrir la entrada.
  await page.goto('/#/bestiario'); await page.getByLabel('Poner foto a Grifo').setInputFiles(await shot(page, 'g.png')); await expect(page.locator('.post', { hasText: 'Grifo' }).locator('.post-img')).toBeVisible()
  await page.goto('/#/clases'); await page.getByLabel('Poner foto a Hechicero').setInputFiles(await shot(page, 'h.png')); await expect(page.locator('.post-img')).toHaveCount(1)
  await page.goto('/#/genetica'); await page.getByRole('button', { name: 'Añadir fotos de Mala Vista' }).click(); await page.getByRole('dialog').locator('input[type=file]').setInputFiles(await shot(page, 'm.png')); await expect(page.getByRole('dialog').locator('.cover img')).toBeVisible()
  // Otra persona, en otro navegador.
  const other = await (await browser.newContext({ baseURL: 'http://127.0.0.1:4173', viewport: { width: 1440, height: 900 } })).newPage()
  await other.goto('/#/razas'); const img = other.locator('.post', { hasText: 'Arachneas' }).locator('.post-img'); await expect(img).toBeVisible(); expect(await img.getAttribute('src')).toBe(second)
  await expect(other.locator('.card-photo')).toHaveCount(0)
  for (const [r, n] of [['bestiario', 'Grifo'], ['clases', 'Hechicero'], ['genetica', 'Mala Vista']]) { await other.goto(`/#/${r}`); await expect(other.locator('.post', { hasText: n }).locator('.post-img').first()).toBeVisible() }
  await other.goto('/#/razas/arachneas'); await other.locator('.cover').click(); await expect(other.getByRole('button', { name: 'Siguiente' })).toBeVisible(); await expect(other.getByRole('button', { name: 'Borrar foto' })).toHaveCount(0); await other.context().close()
  await page.goto('/#/razas/arachneas'); await page.locator('.cover').click(); await page.getByRole('button', { name: 'Borrar foto' }).click(); await page.getByRole('button', { name: 'Sí, borrarla para todos' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click(); await expect(page.locator('.photos img')).toHaveCount(1)
})

test('sin base de datos, las fotos del navegador se publican y las propias se quedan', async ({ page, context }) => {
  await context.addCookies([{ name: 'mundo', value: 'sin-base', url: 'http://127.0.0.1:4173' }])
  await page.goto('/#/bandeja'); await page.getByLabel('Seleccionar todo').check(); await page.getByRole('button', { name: 'Aceptar como canon' }).click()
  await page.goto('/#/personajes'); const lore = page.locator('.lore-cast .post').first(), name = await lore.locator('strong').innerText(); await lore.click(); await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
  // Se pasa a propio, se le pone una foto local y se devuelve al lore: como quedó quien subió fotos antes de compartirlas.
  await page.getByRole('button', { name: 'Pasarlo a mis personajes' }).click(); await page.getByRole('button', { name: 'Sí, darle hoja, trama y perfil' }).click(); await page.getByRole('tab', { name: 'Perfil' }).click()
  await page.getByLabel(`Añadir fotos de ${name}`).setInputFiles(await shot(page, 'p.png')); await expect(page.locator('.cover img')).toHaveAttribute('src', /^data:image/); await expect(page.locator('.only-mine')).toHaveCount(0)
  await page.goto('/#/ajustes'); await page.getByRole('button', { name: 'Poner la clave' }).click(); await key(page); await expect(page.getByRole('button', { name: /guardad.s? aquí/ })).toHaveCount(0)
  await page.locator('.line', { hasText: 'Jugar con' }).getByRole('button', { name: 'Deshacer' }).click(); await page.getByRole('button', { name: 'Publicar una foto guardada aquí' }).click()
  await expect(page.locator('.toast:not(.ghost)')).toContainText('Foto publicada para todos'); await page.goto('/#/personajes'); await expect(page.locator('.lore-cast .post-img')).toHaveAttribute('src', /^\/fotos\//)
})
