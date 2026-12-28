import { expect } from 'bun:test'
import { CAPTION_STYLES } from '@trimo/core'
import { TEXT_COLORS } from '@trimo/theme'
import type { Page } from 'playwright'
import {
  expectProject,
  flow,
  gpuFlow,
  media,
  movePlayhead,
  openEditorWith,
  until,
} from './support/app'
import { importCaptions } from './support/captions'

const KARAOKE = CAPTION_STYLES.karaoke.highlight
const RED = TEXT_COLORS.find((color) => color.key === 'red')?.hex

const openStyles = async (page: Page) => {
  await openEditorWith(page, `${media}/trimo-e2e-logo.png`)
  await importCaptions(page)
  await page
    .getByRole('region', { name: 'Tools' })
    .getByRole('button', { name: 'Captions', exact: true })
    .click()
  return page.getByRole('complementary', { name: 'Inspector' })
}

flow(
  'a caption style highlights the spoken word in any color',
  async (page) => {
    const inspector = await openStyles(page)
    const spoken = inspector.getByRole('radiogroup', { name: 'Spoken word' })
    expect(await spoken.count()).toBe(0)

    await inspector.getByRole('radio', { name: 'Karaoke' }).click()
    await expectProject(
      page,
      (project) => project.texts.every((text) => text.highlight === KARAOKE),
      'every caption highlights its words'
    )
    await spoken.getByRole('radio', { name: 'Red' }).click()
    await expectProject(
      page,
      (project) => project.texts.every((text) => text.highlight === RED),
      'every caption takes the new color'
    )
    expect(
      await inspector
        .getByRole('radio', { name: 'Karaoke' })
        .getAttribute('aria-checked')
    ).toBe('true')

    await inspector.getByRole('radio', { name: 'Classic' }).click()
    await expectProject(
      page,
      (project) => project.texts.every((text) => text.highlight === undefined),
      'a plain style has no highlight'
    )
    await spoken.waitFor({ state: 'detached' })
  }
)

await gpuFlow('the highlight moves from word to word', async (page) => {
  const inspector = await openStyles(page)
  await inspector.getByRole('radio', { name: 'Karaoke' }).click()
  await movePlayhead(page, 600_000)
  const first = await until(
    () => highlightCenter(page),
    (center) => center !== null && center < 0.45,
    'the first word is highlighted'
  )
  await movePlayhead(page, 1_600_000)
  const last = await until(
    () => highlightCenter(page),
    (center) => center !== null && center > 0.55,
    'the last word is highlighted'
  )
  expect(last!).toBeGreaterThan(first!)
})

const highlightCenter = async (page: Page) => {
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
    const { data, width } = context.getImageData(
      0,
      0,
      bitmap.width,
      bitmap.height
    )
    const found = Array.from({ length: data.length / 4 }, (_, index) => index)
      .filter(
        (index) =>
          (data[index * 4] ?? 0) > 230 &&
          Math.abs((data[index * 4 + 1] ?? 0) - 214) < 20 &&
          (data[index * 4 + 2] ?? 0) < 60
      )
      .map((index) => (index % width) / width)
    return found.length < 20
      ? null
      : found.reduce((sum, x) => sum + x, 0) / found.length
  }, shot.toString('base64'))
}
