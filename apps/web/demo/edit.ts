import { layoutClips, type Project, projectDurationUs } from '@trimo/core'
import type { Locator, Page } from 'playwright'
import type { e2eHandle } from '../src/e2e-handle'
import { exportFile, exportResolution } from './config'
import { sources } from './stock'

declare global {
  interface Window {
    trimo: typeof e2eHandle
  }
}

export type Mark = (label: string) => Promise<void>

const hold = (ms: number) => Bun.sleep(ms)
const exact = (name: string) => ({ name, exact: true })
const project = (page: Page) =>
  page.evaluate(() => window.trimo.editorStore.state.history.present)
const until = async (page: Page, check: (current: Project) => boolean) => {
  const deadline = Date.now() + 20_000
  while (!check(await project(page))) {
    if (Date.now() > deadline) throw new Error('The edit did not land')
    await hold(40)
  }
}

export const prepare = async (page: Page) => {
  await page.getByRole('button', exact('Nuevo proyecto')).click()
  await page.waitForURL(/\/editor\//)
  const picker = page.waitForEvent('filechooser')
  await page.getByRole('button', exact('Agregar medios')).click()
  await (await picker).setFiles(sources)
  await page.getByRole('button', exact('Agregar todo')).click()
  await page.waitForFunction(
    (size) =>
      Object.keys(window.trimo.mediaStore.state.proxies).length === size,
    sources.length,
    { timeout: 600_000, polling: 500 }
  )
  await page.locator('canvas[aria-label="Línea de tiempo"]').press('Shift+Z')
  await page.mouse.move(960, 400)
  await hold(1500)
}

export const editTake = async (page: Page, mark: Mark) => {
  const tools = page.getByRole('region', exact('Herramientas'))
  const inspector = page.getByRole('complementary', exact('Inspector'))
  const timeline = page.locator('canvas[aria-label="Línea de tiempo"]')
  const box = await timeline.boundingBox()
  if (!box) throw new Error('Timeline canvas is missing')
  const perSecond =
    (box.width * 0.92 * 1e6) / projectDurationUs(await project(page))
  const x = (seconds: number) => box.x + 12 + seconds * perSecond
  const clipY = box.y + 68
  const rulerY = box.y + 12
  const pointer = { x: 960, y: 400 }

  const glide = async (toX: number, toY: number, ms = 140) => {
    const steps = Math.max(4, Math.round(ms / 14))
    const from = { ...pointer }
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      await page.mouse.move(
        from.x + (toX - from.x) * eased,
        from.y + (toY - from.y) * eased
      )
      await hold(ms / steps)
    }
    pointer.x = toX
    pointer.y = toY
  }
  const tap = async (toX: number, toY: number, ms?: number) => {
    await glide(toX, toY, ms)
    await page.mouse.down()
    await hold(40)
    await page.mouse.up()
  }
  const press = async (target: Locator, ms?: number) => {
    const rect = await target.boundingBox()
    if (!rect) throw new Error('Control is not visible')
    await tap(rect.x + rect.width / 2, rect.y + rect.height / 2, ms)
  }
  const drag = async (
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    ms: number
  ) => {
    await glide(fromX, fromY)
    await page.mouse.down()
    await glide(toX, toY, ms)
    await hold(60)
    await page.mouse.up()
  }
  const key = async (shortcut: string, label: string) => {
    await mark(`key:${label}`)
    await page.keyboard.press(shortcut)
  }
  const tool = (name: string) => tools.getByRole('button', exact(name))
  const radio = (name: string) => inspector.getByRole('radio', exact(name))
  const seek = (seconds: number) => tap(x(seconds), rulerY, 110)
  const spans = async () =>
    layoutClips((await project(page)).clips).map((clip) => ({
      start: clip.startUs / 1e6,
      end: clip.endUs / 1e6,
    }))
  const span = async (index: number) => {
    const found = (await spans())[index]
    if (!found) throw new Error(`Missing clip ${index}`)
    return found
  }
  const selectClip = async (index: number) => {
    const found = await span(index)
    await tap(x((found.start + found.end) / 2), clipY, 120)
  }
  const root = async () => {
    for (
      let level = 0;
      level < 4 && !(await tool('Texto').isVisible());
      level += 1
    ) {
      await press(tool('Atrás'), 120)
      await hold(80)
    }
  }

  await mark('hook')
  await selectClip(0)
  await press(tool('Filtros'))
  await hold(150)
  await key('l', 'L|Reproducir')
  for (const look of [
    'B/N',
    'Vívido',
    'Frío',
    'Sepia',
    'Cálido',
    'Desvanecido',
    'Vívido',
  ]) {
    await press(radio(look), 90)
    await hold(300)
  }
  await key('k', 'K|Pausa')

  await mark('scrub')
  await glide(x(1), rulerY)
  await page.mouse.down()
  for (const seconds of [16, 34, 8, 28, 3]) {
    await glide(x(seconds), rulerY, 240)
  }
  await page.mouse.up()

  await mark('split')
  const dunes = await span(1)
  for (const offset of [1.6, 3.3, 5]) {
    await seek(dunes.start + offset)
    await hold(120)
    await key('s', 'S|Dividir')
    await until(
      page,
      (current) =>
        current.clips.length ===
        sources.length + [1.6, 3.3, 5].indexOf(offset) + 1
    )
    await hold(150)
  }
  await selectClip(2)
  await hold(150)
  await key('Delete', 'Supr|Borrar')
  await until(page, (current) => current.clips.length === sources.length + 2)
  await hold(350)

  await mark('trim')
  const trimmed = await span(0)
  await selectClip(0)
  await hold(120)
  const handleY = box.y + 46
  await drag(x(trimmed.end) - 4, handleY, x(trimmed.end - 2.2), handleY, 420)
  await until(
    page,
    (current) =>
      current.clips.length === sources.length + 2 &&
      (layoutClips(current.clips)[0]?.endUs ?? Infinity) <
        trimmed.end * 1e6 - 1e6
  )
  await hold(350)

  await mark('reorder')
  const glacier = (await spans()).length - 4
  const target = await span(glacier)
  await drag(x((target.start + target.end) / 2), clipY, x(0.6), clipY - 6, 700)
  await hold(400)

  await mark('transition')
  await selectClip(0)
  await press(tool('Transición'))
  await press(radio('Acercar'), 110)
  await hold(250)
  await press(radio('Barrido'), 110)
  await until(page, (current) => current.clips[0]?.transition?.kind === 'wipe')
  const first = await span(0)
  await seek(first.end - 1.6)
  await key('l', 'L|Reproducir')
  await hold(1500)
  await key('k', 'K|Pausa')

  await mark('speed')
  await selectClip(1)
  await press(tool('Velocidad'))
  await press(radio('2×'), 110)
  await until(page, (current) => current.clips[1]?.speed === 2)
  await hold(200)
  const fast = await span(1)
  await seek(fast.start + 0.1)
  await key('l', 'L|Reproducir')
  await hold(1300)
  await key('k', 'K|Pausa')

  await mark('keyframe')
  const placed = await spans()
  const zoomIndex = placed.findIndex(
    (candidate, index) => index > 1 && candidate.end - candidate.start > 6
  )
  const zoomed = await span(zoomIndex)
  await selectClip(zoomIndex)
  await seek(zoomed.start + 0.15)
  await key('p', 'P|Fotograma clave')
  await seek(zoomed.start + 2.2)
  await press(tool('Transformar'))
  const thumb = inspector.getByRole('slider', exact('Escala'))
  const [knob, track] = await Promise.all([
    thumb.boundingBox(),
    thumb.locator('xpath=../..').boundingBox(),
  ])
  if (!knob || !track) throw new Error('Scale slider is missing')
  const knobY = knob.y + knob.height / 2
  await drag(
    knob.x + knob.width / 2,
    knobY,
    track.x + track.width * 0.44,
    knobY,
    420
  )
  await hold(150)
  await seek(zoomed.start + 0.1)
  await key('l', 'L|Reproducir')
  await hold(2000)
  await key('k', 'K|Pausa')

  await mark('text')
  await root()
  await seek(0.2)
  await press(tool('Texto'))
  await press(tool('Agregar texto'))
  const field = inspector.getByRole('textbox', exact('Texto'))
  await field.fill('')
  await field.pressSequentially('ISLANDIA 4K', { delay: 35 })
  await mark('key:Ctrl+Enter|Listo')
  await field.press('Control+Enter')
  await until(page, (current) => current.texts.length === 1)
  await seek(0.1)
  await key('l', 'L|Reproducir')
  await hold(1600)
  await key('k', 'K|Pausa')

  await mark('sweep')
  await root()
  await glide(x(0.5), rulerY)
  await page.mouse.down()
  for (const seconds of [30, 4, 22, 12, 26, 2]) {
    await glide(x(seconds), rulerY, 200)
  }
  await page.mouse.up()

  await mark('final')
  await seek(0)
  await key('l', 'L|Reproducir')
  await hold(5200)
  await key('k', 'K|Pausa')

  await mark('exportSettings')
  await press(page.getByRole('button', exact('Exportar')))
  const dialog = page.getByRole('dialog')
  await dialog
    .getByLabel('Resolución')
    .selectOption({ label: exportResolution })
  await dialog.getByLabel('Fotogramas').selectOption({ label: '30 fps' })
  await hold(300)
  await press(dialog.getByRole('button', exact('Exportar')))
  await dialog.waitFor({ state: 'hidden' })
  await mark('export')
  const status = page.getByRole('region', exact('Exportar'))
  const completed = status.getByText(
    'Exportación completa',
    exact('Exportación completa')
  )
  const rejected = page.getByText(
    'No se pudo exportar',
    exact('No se pudo exportar')
  )
  await completed.or(rejected).waitFor({ timeout: 900_000 })
  if (await rejected.isVisible())
    throw new Error('Trimo reported: No se pudo exportar')
  await mark('result')
  await hold(1500)
  const download = page.waitForEvent('download')
  await status.getByRole('button', exact('Descargar')).click()
  await (await download).saveAs(exportFile)
  const timelineSeconds = projectDurationUs(await project(page)) / 1e6
  return { timelineSeconds, resolution: exportResolution }
}
