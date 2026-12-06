import { clipDurationUs, projectDurationUs } from '@trimo/core'
import type { Page } from 'playwright'
import type { e2eHandle } from '../src/e2e-handle'
import { exportFile, exportResolution } from './config'
import { sources } from './stock'

declare global {
  interface Window {
    trimo: typeof e2eHandle
  }
}

export type Mark = (label: string) => Promise<void>

const hold = (ms = 750) => Bun.sleep(ms)
const exact = (name: string) => ({ name, exact: true })
const project = (page: Page) =>
  page.evaluate(() => window.trimo.editorStore.state.history.present)
const count = (page: Page, clips: number) =>
  page.waitForFunction(
    (size) =>
      window.trimo.editorStore.state.history.present.clips.length === size,
    clips,
    { timeout: 45_000 }
  )

export const editTake = async (page: Page, mark: Mark) => {
  const button = (name: string) => page.getByRole('button', exact(name))
  const tools = page.getByRole('region', exact('Herramientas'))
  const tool = (name: string) => tools.getByRole('button', exact(name))
  const inspector = page.getByRole('complementary', exact('Inspector'))
  const radio = (name: string) => inspector.getByRole('radio', exact(name))
  const timeline = page.locator('canvas[aria-label="Línea de tiempo"]')
  const play = button('Reproducir')
  const pause = button('Pausar')
  const playhead = page.getByLabel('Posición del cabezal')
  const rewind = async (seconds: number) => {
    const box = await timeline.boundingBox()
    if (!box) throw new Error('Timeline canvas is missing')
    const duration = projectDurationUs(await project(page)) / 1e6
    await timeline.click({
      position: { x: 12 + (seconds * box.width * 0.92) / duration, y: 12 },
    })
  }
  const toolsHome = async () => {
    for (
      let level = 0;
      level < 4 && (await tool('Atrás').isVisible());
      level += 1
    ) {
      await tool('Atrás').click()
    }
  }

  await button('Nuevo proyecto').click()
  await page.waitForURL(/\/editor\//)
  await hold(700)
  await mark('import')
  const picker = page.waitForEvent('filechooser')
  await button('Agregar medios').click()
  await (await picker).setFiles(sources)
  await count(page, sources.length)
  await timeline.press('Shift+Z')
  await hold(900)

  await mark('play')
  const previous = await playhead.textContent()
  const start = performance.now()
  await play.click()
  await page.waitForFunction(
    (timecode) =>
      document.querySelector('output[aria-label="Posición del cabezal"]')
        ?.textContent !== timecode,
    previous
  )
  const playheadMs = performance.now() - start
  await hold(2900)
  await pause.click()

  await mark('scrub')
  await timeline.press('Shift+Z')
  const box = await timeline.boundingBox()
  if (!box) throw new Error('Timeline canvas is missing')
  const y = box.y + 12
  await page.mouse.move(box.x + box.width * 0.1, y)
  await page.mouse.down()
  for (const fraction of [0.17, 0.45, 0.81, 0.61, 0.34, 0.08]) {
    await page.mouse.move(box.x + box.width * fraction, y, { steps: 5 })
    await hold(170)
  }
  await page.mouse.up()
  await rewind(3)
  await hold()

  await mark('split')
  await timeline.press('s')
  await count(page, sources.length + 1)
  await hold(850)
  await timeline.click({ position: { x: box.width * 0.105, y: 56 } })
  await timeline.press('Delete')
  await count(page, sources.length)
  await hold(800)
  await timeline.press('Control+z')
  await count(page, sources.length + 1)
  await hold(1050)
  await timeline.press('Control+z')
  await count(page, sources.length)

  await mark('transition')
  await timeline.click({ position: { x: box.width * 0.08, y: 56 } })
  if (!(await tool('Transición').isVisible())) await tool('Editar').click()
  await tool('Transición').click()
  await radio('Barrido').click()
  await page.waitForFunction(
    () =>
      window.trimo.editorStore.state.history.present.clips[0]?.transition
        ?.kind === 'wipe'
  )
  await timeline.press('Shift+Z')
  const first = (await project(page)).clips[0]!
  await rewind(clipDurationUs(first) / 1e6 - 1.5)
  await play.click()
  await hold(2700)
  await pause.click()

  await mark('filter')
  await rewind(1.3)
  await toolsHome()
  await tool('Filtros').click()
  await tool('Filtro del clip').click()
  await radio('B/N').click()
  await hold(850)
  await radio('Vívido').click()
  await page.waitForFunction(
    () =>
      window.trimo.editorStore.state.history.present.clips[0]?.filter ===
      'vivid'
  )
  await hold(1200)

  await mark('text')
  await toolsHome()
  await rewind(0.5)
  await tool('Texto').click()
  await tool('Agregar texto').click()
  const field = inspector.getByRole('textbox', exact('Texto'))
  await field.fill('TIERRA EN MOVIMIENTO')
  await field.press('Control+Enter')
  await tool('Animación').click()
  await inspector
    .getByRole('radiogroup', exact('Animación: Entrada'))
    .getByRole('radio', exact('Escribir'))
    .click()
  await page.waitForFunction(
    () =>
      window.trimo.editorStore.state.history.present.texts[0]?.animIn.kind ===
      'typewriter'
  )
  await rewind(0.1)
  await play.click()
  await hold(2700)
  await pause.click()

  await mark('exportSettings')
  await button('Exportar').click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByLabel('Resolución')
    .selectOption({ label: exportResolution })
  await dialog.getByLabel('Fotogramas').selectOption({ label: '30 fps' })
  await hold(950)
  const timelineSeconds = projectDurationUs(await project(page)) / 1e6
  await page.evaluate(
    (duration) => window.trimoDemo.armExport(duration),
    timelineSeconds
  )
  await mark('export')
  await dialog.getByRole('button', exact('Exportar')).click()
  const status = page.getByRole('region', exact('Exportar'))
  const completed = status.getByText('Exportación completa', { exact: true })
  const rejected = page.getByText('No se pudo exportar', { exact: true })
  await completed.or(rejected).waitFor({ timeout: 900_000 })
  if (await rejected.isVisible())
    throw new Error('Trimo reported: No se pudo exportar')
  await page.waitForFunction(() => window.trimoDemo.exportDoneMs !== null)
  await mark('result')
  await hold(3400)
  const download = page.waitForEvent('download')
  await status.getByRole('button', exact('Descargar')).click()
  await (await download).saveAs(exportFile)
  const timing = await page.evaluate(() => ({
    interactiveMs: window.trimoDemo.readyMs!,
    exportStartMs: window.trimoDemo.exportStartMs!,
    exportDoneMs: window.trimoDemo.exportDoneMs!,
  }))
  const elapsedSeconds = (timing.exportDoneMs - timing.exportStartMs) / 1000
  return {
    ...timing,
    playheadMs,
    timelineSeconds,
    resolution: exportResolution,
    elapsedSeconds,
    realtime: timelineSeconds / elapsedSeconds,
  }
}
