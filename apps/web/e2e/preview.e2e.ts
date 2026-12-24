import { expect } from 'bun:test'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  gpuFlow,
  history,
  media,
  movePlayhead,
  openEditor,
  previewLuma,
  project,
  until,
} from './support/app'

flow('the crop box crops on the preview in one undo step', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await movePlayhead(page, 500_000)
  await page.keyboard.press('e')
  await page.keyboard.press('c')
  const cropBox = page.getByTestId('crop-box')
  await cropBox.waitFor()
  await expect(page.getByTestId('transform-box').isHidden()).resolves.toBe(true)

  const box = (await cropBox.boundingBox())!
  const steps = (await history(page)).steps
  const edge = { x: box.x + 2, y: box.y + box.height / 2 }
  await page.mouse.move(edge.x, edge.y)
  await page.mouse.down()
  await page.mouse.move(edge.x + box.width / 4, edge.y, { steps: 8 })
  const during = await history(page)
  expect(during.drafting).toBe(true)
  expect(during.steps).toBe(steps)
  await page.mouse.up()
  await expectProject(
    page,
    (p) => Math.abs((p.clips[0]?.crop.left ?? 0) - 0.25) < 0.02,
    'dragging the left edge crops a quarter of the source'
  )
  const after = await history(page)
  expect(after.steps).toBe(steps + 1)
  expect(after.drafting).toBe(false)
  const cropped = (await cropBox.boundingBox())!
  expect(cropped.width).toBeLessThan(box.width * 0.8)

  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.clips[0]?.crop.left === 0,
    'one undo restores the whole drag'
  )

  await page.keyboard.press('Escape')
  await cropBox.waitFor({ state: 'detached' })
  console.log('ok: closing Crop removes the crop box')
})

flow('dragging text past the margins shows the safe area', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Text', exact: true }).click()
  await tools.getByRole('button', { name: 'Add text' }).click()
  await expectProject(page, (p) => p.texts.length === 1, 'Add text')
  await page
    .getByRole('complementary', { name: 'Inspector' })
    .getByRole('textbox', { name: 'Text' })
    .press('Escape')
  const safeArea = page.getByTestId('text-safe-area')
  const shown = () =>
    safeArea.evaluate((element: HTMLElement) => element.style.opacity === '1')
  const start = (await page.getByTestId('transform-box').boundingBox())!
  const area = (await safeArea.boundingBox())!
  const center = { x: area.x + area.width / 2, y: area.y + area.height / 2 }

  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(center.x, center.y, { steps: 8 })
  await page.mouse.up()
  await until(async () => !(await shown()), Boolean, 'centered text is inside')

  await page.mouse.move(center.x, center.y)
  await page.mouse.down()
  await page.mouse.move(center.x + 10, center.y, { steps: 4 })
  expect(await shown()).toBe(false)
  await page.mouse.move(area.x + 2, center.y, { steps: 8 })
  await until(shown, Boolean, 'the safe area shows once the text crosses it')
  await page.mouse.up()
  await until(async () => !(await shown()), Boolean, 'releasing hides it')
})

await gpuFlow(
  'a clip fade in darkens the start of the preview',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Edit' }).click()
    await tools.getByRole('button', { name: 'Fade', exact: true }).click()
    const fadeIn = page
      .getByRole('complementary', { name: 'Inspector' })
      .getByRole('slider', { name: 'Fade in' })
    await fadeIn.press('End')
    await fadeIn.press('PageDown')
    await expectProject(
      page,
      (p) => p.clips[0]?.fadeInUs === 3_000_000,
      'Fade in is 3 s'
    )

    await movePlayhead(page, 3_500_000)
    await until(
      () => previewLuma(page),
      (luma) => luma > 90,
      'after the fade the clip shows at full brightness'
    )
    await movePlayhead(page, 300_000)
    await until(
      () => previewLuma(page),
      (luma) => luma < 30,
      'near the start the clip is still almost black'
    )
  }
)

flow(
  'an overlay bigger than the canvas drags from outside it',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    await choose(
      page,
      () =>
        page
          .getByRole('region', { name: 'Tools' })
          .getByRole('button', { name: 'Overlay', exact: true })
          .click(),
      `${media}/trimo-e2e-logo.png`
    )
    await expectProject(
      page,
      (p) => p.overlays.length === 1,
      'added an overlay'
    )
    await page.evaluate(() =>
      window.trimo.edit((current) => ({
        ...current,
        overlays: current.overlays.map((overlay) => ({
          ...overlay,
          transform: { ...overlay.transform, scale: 3 },
        })),
      }))
    )
    await page.getByTestId('transform-box').waitFor()

    const preview = page.getByRole('region', { name: 'Preview' })
    const canvas = (await preview
      .locator('canvas:not([role="img"])')
      .first()
      .boundingBox())!
    const area = (await preview.boundingBox())!
    const grab =
      canvas.x - area.x <= canvas.y - area.y
        ? { x: canvas.x - 8, y: canvas.y + canvas.height / 2 }
        : { x: canvas.x + canvas.width / 2, y: canvas.y - 8 }
    const start = (await project(page)).overlays.at(0)!.transform
    await page.mouse.move(grab.x, grab.y)
    await page.mouse.down()
    await page.mouse.move(grab.x + 40, grab.y + 40, { steps: 8 })
    await page.mouse.up()
    await expectProject(
      page,
      (p) =>
        (p.overlays[0]?.transform.x ?? 0) > start.x &&
        (p.overlays[0]?.transform.y ?? 0) > start.y,
      'grabbing the overlay outside the canvas moves it'
    )
  }
)

flow('the preview goes full screen and back', async (page) => {
  await openEditor(page)
  const preview = page.getByRole('region', { name: 'Preview' })
  const fullscreen = () =>
    page.evaluate(
      () => document.fullscreenElement?.getAttribute('aria-label') ?? null
    )

  await preview.getByRole('button', { name: 'Full screen' }).click()
  await until(fullscreen, (label) => label === 'Preview', 'the button enters')
  await preview.getByRole('button', { name: 'Play' }).waitFor()
  await preview.getByRole('button', { name: 'Exit full screen' }).click()
  await until(fullscreen, (label) => label === null, 'the button exits')

  await page.keyboard.press('f')
  await until(fullscreen, (label) => label === 'Preview', 'F enters')
  await page.keyboard.press('f')
  await until(fullscreen, (label) => label === null, 'F exits')
})

flow('the full screen bar shows the progress and seeks', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  const preview = page.getByRole('region', { name: 'Preview' })
  const bar = preview.getByRole('slider', { name: 'Playback position' })
  await expect(bar.count()).resolves.toBe(0)

  await movePlayhead(page, 500_000)
  await page.keyboard.press('f')
  await bar.waitFor()
  const position = async () => Number(await bar.inputValue())
  await until(
    position,
    (us) => us === 500_000,
    'the bar starts at the playhead'
  )

  const box = (await bar.boundingBox())!
  const endUs = Number(await bar.getAttribute('max'))
  await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 8,
  })
  await page.mouse.up()
  await until(
    position,
    (us) => Math.abs(us - endUs / 2) < endUs * 0.03,
    'dragging the bar seeks'
  )
  const dragged = await position()
  await page.keyboard.press('ArrowRight')
  await until(
    position,
    (us) => us - dragged > 1_000 && us - dragged < 100_000,
    'an arrow key steps one frame'
  )

  const stepped = await position()
  await page.keyboard.press('Space')
  await until(position, (us) => us > stepped, 'the bar follows playback')

  await preview.getByRole('button', { name: 'Exit full screen' }).click()
  await bar.waitFor({ state: 'detached' })
})
