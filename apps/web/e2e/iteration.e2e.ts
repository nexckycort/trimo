import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  gpuFlow,
  media,
  openEditor,
  until,
} from './support/app'

const spectrumInk = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      'canvas[aria-label="Audio spectrum"]'
    )
    const pixels = canvas
      ?.getContext('2d')
      ?.getImageData(0, 0, canvas.width, canvas.height).data
    return pixels
      ? pixels.filter((alpha, index) => index % 4 === 3 && alpha > 0).length
      : 0
  })

await gpuFlow(
  'the spectrum moves while the video plays and clears on pause',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    const preview = page.getByRole('region', { name: 'Preview' })
    expect(await spectrumInk(page)).toBe(0)
    await preview.getByRole('button', { name: 'Play' }).click()
    await until(
      () => spectrumInk(page),
      (ink) => ink > 0,
      'the bars move'
    )
    await preview.getByRole('button', { name: 'Pause' }).click()
    await until(
      () => spectrumInk(page),
      (ink) => ink === 0,
      'the bars clear'
    )
  }
)

flow('a comment marks a region and survives a reload', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  const preview = page.getByRole('region', { name: 'Preview' })
  await preview.getByRole('button', { name: 'Feedback' }).click()
  const panel = page.getByRole('complementary', { name: 'Feedback' })
  await panel.getByText('No comments yet').waitFor()

  await panel.getByRole('button', { name: 'Mark region' }).click()
  const box = (await preview
    .locator('canvas:not([role="img"])')
    .first()
    .boundingBox())!
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, {
    steps: 6,
  })
  await page.mouse.up()
  await panel.getByRole('button', { name: 'Mark region ✓' }).waitFor()

  await panel
    .getByPlaceholder('What should change at this moment?')
    .fill('Make the title bigger')
  await panel.getByRole('button', { name: 'Add comment' }).click()
  await panel.getByText('Make the title bigger').waitFor()

  await until(
    () =>
      page.evaluate(async () => {
        const present = window.trimo.editorStore.state.history.present
        const loaded = await window.trimo.loadProject(present.id)
        return loaded._tag === 'Ok' ? loaded.project.clips.length : 0
      }),
    (clips) => clips === 1,
    'the project is saved'
  )
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
  await preview.getByRole('button', { name: 'Feedback' }).click()
  await panel.getByText('Make the title bigger').waitFor()
  await panel.getByRole('button', { name: 'Resolve' }).click()
  await panel.getByRole('button', { name: 'Reopen' }).waitFor()
})
