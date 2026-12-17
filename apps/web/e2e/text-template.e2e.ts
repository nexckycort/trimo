import type { Page } from 'playwright'
import { chooseAdded, gpuFlow, media, openEditor, until } from './support/app'

await gpuFlow(
  'a text template shows the selected text where its entrance starts',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const tools = page.getByRole('region', { name: 'Tools' })
    const inspector = page.getByRole('complementary', { name: 'Inspector' })
    await tools.getByRole('button', { name: 'Text', exact: true }).click()
    await tools.getByRole('button', { name: 'Add text' }).click()
    await inspector.getByRole('radio', { name: 'Impact' }).click()
    await until(
      () => impactPixels(page),
      (count) => count > 300,
      'the selected text is drawn in the Impact color'
    )

    await page.evaluate(() =>
      window.trimo.editorStore.setState((state) => ({
        ...state,
        selection: null,
      }))
    )
    await until(
      () => impactPixels(page),
      (count) => count < 200,
      'the unselected text shows its first animation frame'
    )
  }
)

const impactPixels = async (page: Page) => {
  const shot = await page
    .getByRole('region', { name: 'Preview' })
    .locator('canvas:not([role="img"])')
    .first()
    .screenshot()
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${base64}`)).blob()
    )
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext(
      '2d'
    )!
    context.drawImage(bitmap, 0, 0)
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data
    return Array.from(
      { length: pixels.length / 4 },
      (_, index) =>
        (pixels[index * 4] ?? 0) > 245 &&
        Math.abs((pixels[index * 4 + 1] ?? 0) - 214) < 8 &&
        (pixels[index * 4 + 2] ?? 255) < 30
    ).filter(Boolean).length
  }, shot.toString('base64'))
}
