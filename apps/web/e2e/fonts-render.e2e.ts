import type { Page } from 'playwright'
import {
  reloadWithImportedFont,
  openEditorWith,
  choose,
  expectProject,
  gpuFlow,
  media,
  root,
  until,
} from './support/app'
import { downloadsOf, startExport, withoutPickers } from './support/export'
import { videoFrame, changedPixels } from './support/frames'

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
  return videoFrame(page, file.path, 0.5)
}

await gpuFlow(
  'an imported font is drawn in the preview, after a reload and in the export',
  async (page) => {
    await withoutPickers(page)
    await openEditorWith(page, `${media}/trimo-e2e-a.mp4`)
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

    await reloadWithImportedFont(page)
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
    await expectProject(
      page,
      (current) => current.texts.length === 1,
      'the text is restored after export'
    )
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
