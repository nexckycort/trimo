import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  gpuFlow,
  media,
  openEditor,
  root,
  until,
} from './support/app'
import { downloadsOf, startExport, withoutPickers } from './support/export'

const ANTON = `${root}/../mobile/modules/trimo-engine/fonts/Anton-Regular.ttf`

const previewShot = async (page: Page) => {
  const area = await page
    .getByRole('region', { name: 'Preview' })
    .locator('canvas:not([role="img"])')
    .first()
    .boundingBox()
  if (!area) throw new Error('The preview has no canvas')
  return (await page.screenshot({ clip: area })).toString('base64')
}

const exportedFrame = async (page: Page) => {
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const downloads = downloadsOf(page, 1)
  await startExport(page.getByRole('dialog'))
  const [file] = await downloads
  if (!file) throw new Error('Nothing was exported')
  const video = Buffer.from(await Bun.file(file.path).arrayBuffer())
  return page.evaluate(async (base64) => {
    const player = document.createElement('video')
    player.muted = true
    player.src = `data:video/mp4;base64,${base64}`
    await new Promise((resolve) =>
      player.addEventListener('loadeddata', resolve, { once: true })
    )
    player.currentTime = 0.5
    await new Promise((resolve) =>
      player.addEventListener('seeked', resolve, { once: true })
    )
    const canvas = document.createElement('canvas')
    canvas.width = player.videoWidth
    canvas.height = player.videoHeight
    canvas.getContext('2d')!.drawImage(player, 0, 0)
    return canvas.toDataURL('image/png').replace(/^[^,]*,/, '')
  }, video.toString('base64'))
}

const changedPixels = (page: Page, first: string, second: string) =>
  page.evaluate(
    async (shots) => {
      const [a, b] = await Promise.all(
        shots.map(async (base64) => {
          const image = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${base64}`)).blob()
          )
          const canvas = new OffscreenCanvas(image.width, image.height)
          const context = canvas.getContext('2d')!
          context.drawImage(image, 0, 0)
          return context.getImageData(0, 0, image.width, image.height).data
        })
      )
      if (!a || !b) return 0
      return a.filter(
        (value, index) =>
          index % 4 === 0 && Math.abs(value - (b[index] ?? 0)) > 40
      ).length
    },
    [first, second]
  )

await gpuFlow(
  'an imported font is drawn in the preview, after a reload and in the export',
  async (page) => {
    await withoutPickers(page)
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Edit', exact: true }).waitFor()
    await tools.getByRole('button', { name: 'Text', exact: true }).click()
    await tools.getByRole('button', { name: 'Add text' }).click()
    await tools.getByRole('button', { name: 'Font', exact: true }).click()
    const inspector = page.getByRole('complementary', { name: 'Inspector' })
    await inspector.getByRole('radio', { name: 'My fonts' }).click()
    await Bun.sleep(1500)
    const system = await previewShot(page)

    await choose(
      page,
      () => inspector.getByRole('button', { name: 'Import font' }).click(),
      ANTON
    )
    await until(
      async () => changedPixels(page, system, await previewShot(page)),
      (changed) => changed > 200,
      'the preview draws the imported font'
    )
    await Bun.sleep(1500)
    const imported = await previewShot(page)

    await until(
      () =>
        page.evaluate(async () => {
          const id = window.trimo.editorStore.state.history.present.id
          const saved = await window.trimo.loadProject(id)
          return saved._tag === 'Ok' ? saved.project.texts[0]?.font : null
        }),
      (font) => font?.startsWith('imported-'),
      'the imported font is saved'
    )
    await page.reload()
    await page.waitForFunction(() => 'trimo' in window)
    await expectProject(
      page,
      (current) => current.texts.length === 1,
      'the project is open again'
    )
    await until(
      async () => changedPixels(page, imported, await previewShot(page)),
      (changed) => changed < 100,
      'a fresh page draws the imported font'
    )

    const withImported = await exportedFrame(page)
    await page.reload()
    await page.waitForFunction(() => 'trimo' in window)
    await page.evaluate(() => {
      const text = window.trimo.editorStore.state.history.present.texts[0]
      if (!text) throw new Error('The text is gone')
      window.trimo.select({ scope: 'text', id: text.id })
    })
    const all = inspector.getByRole('radio', { name: 'All' })
    if (!(await all.isVisible()))
      await tools.getByRole('button', { name: 'Font', exact: true }).click()
    await all.click()
    await inspector
      .getByRole('searchbox', { name: 'Search fonts' })
      .fill('pacif')
    await inspector
      .getByRole('button', { name: 'Pacifico', exact: true })
      .click()
    await expectProject(
      page,
      (current) => !current.texts[0]?.font.startsWith('imported-'),
      'the text is back to a bundled font'
    )
    const changed = await changedPixels(
      page,
      withImported,
      await exportedFrame(page)
    )
    if (changed < 200)
      throw new Error(`The export ignored the imported font: ${changed}`)
  }
)
