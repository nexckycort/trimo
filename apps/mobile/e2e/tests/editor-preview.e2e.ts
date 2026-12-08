import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/mobile'
import { expect, type Locator } from 'e2e'
import { adb, clearLog, playbackErrors } from './support/adb.ts'
import { createProject, freshApp, SEEDED } from './support/app.ts'
import {
  pictureDifference,
  pixelDifference,
  shareNear,
} from './support/pixels.ts'
import { dragWithoutFling, scrubBy, selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
  await scrubBy(screen, device, 1.5)
  await expect(screen.getByTestId('timecode')).toHaveValue('00:01 / 00:08')
  clearLog(device)
})

test('placing, resizing and dragging an image overlay keeps the video frame under it', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  const before = await settled(preview, 'before')
  await screen.getByTestId('tool-overlay').tap()
  const overlay = screen.getByLabel(/^Overlay\. Drag to move it/)
  await expect(async () => {
    const tile = screen.getByLabel(SEEDED.logo).first()
    if (await tile.isVisible()) await tile.tap({ timeout: 2_000 })
    await expect(overlay).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 40_000 })
  await expectSameVideoFrame(before, preview, 'placed')

  const placed = await box(overlay)
  const corner = {
    x: Math.round(placed.x + placed.width - 4),
    y: Math.round(placed.y + placed.height - 4),
  }
  dragWithoutFling(device, corner, { x: corner.x + 50, y: corner.y + 50 })
  await expect
    .poll(async () => (await box(overlay)).width - placed.width)
    .toBeGreaterThan(40)
  await expectSameVideoFrame(before, preview, 'resized')

  const resized = await box(overlay)
  dragWithoutFling(device, center(resized), {
    x: center(resized).x - 60,
    y: center(resized).y - 150,
  })
  await expect
    .poll(async () => resized.y - (await box(overlay)).y)
    .toBeGreaterThan(100)
  await expectSameVideoFrame(before, preview, 'dragged')

  await expect(screen.getByTestId('timecode')).toHaveValue('00:01 / 00:08')
  expect(playbackErrors(device)).toBe(0)
})

test('an image overlay added while paused shows in the preview', async ({
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await screen.getByTestId('tool-overlay').tap()
  const overlay = screen.getByLabel(/^Overlay\. Drag to move it/)
  await expect(async () => {
    const tile = screen.getByLabel(SEEDED.logo).first()
    if (await tile.isVisible()) await tile.tap({ timeout: 2_000 })
    await expect(overlay).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 40_000 })
  await expect
    .poll(
      async () => shareNear(await preview.screenshot('overlay'), LOGO_PINK),
      { timeout: 15_000 }
    )
    .toBeGreaterThan(LOGO_SHOWN)
})

test('an overlay wider than the canvas drags from the stage beside it', async ({
  device,
  screen,
}) => {
  await screen.getByTestId('tool-overlay').tap()
  const overlay = screen.getByLabel(/^Overlay\. Drag to move it/)
  await expect(async () => {
    const tile = screen.getByLabel(SEEDED.logo).first()
    if (await tile.isVisible()) await tile.tap({ timeout: 2_000 })
    await expect(overlay).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 40_000 })

  const frame = await box(screen.getByTestId('preview'))
  expect(frame.x).toBeGreaterThan(24)
  const placed = await box(overlay)
  const corner = {
    x: Math.round(placed.x + placed.width - 4),
    y: Math.round(placed.y + placed.height - 4),
  }
  const grow = Math.round(frame.width * 0.4)
  dragWithoutFling(device, corner, { x: corner.x + grow, y: corner.y + grow })
  await expect
    .poll(async () => (await box(overlay)).width)
    .toBeGreaterThanOrEqual(frame.width - 2)

  const wide = await box(overlay)
  const grab = { x: Math.round(frame.x - 12), y: center(frame).y }
  dragWithoutFling(device, grab, { x: grab.x, y: grab.y + 100 })
  await expect
    .poll(async () => (await box(overlay)).y - wide.y)
    .toBeGreaterThan(60)
})

test('switching between filters repaints the same video frame', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await screen.getByTestId('tool-filters').tap()
  await screen.getByTestId('tool-filters.add').tap()
  await expect(screen.getByRole('button', 'Vivid')).toBeSelected()
  const vivid = await settled(preview, 'vivid')
  await screen.getByTestId('filter-tab-classic').tap()
  await screen.getByRole('button', 'B&W').tap()
  await expect
    .poll(async () =>
      pixelDifference(vivid, await preview.screenshot('switched'))
    )
    .toBeGreaterThan(0.03)
  const blackAndWhite = await settled(preview, 'black-and-white')
  await screen.getByTestId('filter-tab-color').tap()
  await screen.getByRole('button', 'Vivid').tap()
  await expect
    .poll(async () =>
      pixelDifference(vivid, await preview.screenshot('vivid-again'))
    )
    .toBeLessThan(SAME)
  await screen.getByTestId('filter-tab-classic').tap()
  await screen.getByRole('button', 'B&W').tap()
  await expect
    .poll(async () =>
      pixelDifference(
        blackAndWhite,
        await preview.screenshot('black-and-white-again')
      )
    )
    .toBeLessThan(SAME)
  await expect(screen.getByTestId('timecode')).toHaveValue('00:01 / 00:08')
  expect(playbackErrors(device)).toBe(0)
})

test('undoing and redoing a split in quick succession keeps the preview loaded', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await screen.getByTestId('tool-clip.split').tap()
  const undo = center(await box(screen.getByRole('button', 'Undo')))
  const redo = center(await box(screen.getByRole('button', 'Redo')))
  adb(
    device,
    'shell',
    REPEATS.flatMap(() => [undo, redo])
      .map((point) => `input tap ${point.x} ${point.y}`)
      .join(' && sleep 0.25 && ')
  )
  await expect(screen.getByRole('button', 'Undo')).toBeEnabled()
  await setTimeout(SETTLE_MS)
  await expect(screen.getByText(/could not be loaded/)).toBeHidden()
  expect(playbackErrors(device)).toBe(0)
})

test('the transform panel has position, zoom and rotation sliders, and holding the clip at the center shows the guides', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await selectClipAt(screen, device, 0)
  const transform = screen.getByTestId('tool-clip.transform')
  const tool = await box(screen.getByTestId('tool-clip.split'))
  const width = (await box(screen.getByTestId('timeline'))).width
  const y = Math.round(tool.y + tool.height / 2)
  await expect(async () => {
    if (!(await transform.isVisible()))
      dragWithoutFling(
        device,
        { x: Math.round(width * 0.8), y },
        { x: Math.round(width * 0.25), y }
      )
    await expect(transform).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
  await transform.tap()
  for (const label of ['Position X', 'Position Y', 'Zoom', 'Rotation'])
    await expect(screen.getByLabel(label, { exact: true })).toBeVisible()

  const frame = screen.getByLabel(/^Clip frame\. Drag to move it/)
  const before = await settled(preview, 'before-guides')
  const start = center(await box(frame))
  adb(
    device,
    'shell',
    [
      `input motionevent DOWN ${start.x} ${start.y}`,
      `input motionevent MOVE ${start.x + 30} ${start.y + 30}`,
      `input motionevent MOVE ${start.x + 33} ${start.y + 33}`,
    ].join(' && ')
  )
  const held = await preview.screenshot('guides')
  adb(device, 'shell', `input motionevent UP ${start.x + 33} ${start.y + 33}`)
  expect(pixelDifference(before, held)).toBeGreaterThan(GUIDES)
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('released'))
    )
    .toBeLessThan(SAME)
})

const REPEATS = [0, 1, 2, 3]
const SETTLE_MS = 3_000
const SAME = 0.004
const GUIDES = 0.002
const SAME_PICTURE = 0.02
const LOGO_PINK = [254, 50, 100] as const
const LOGO_SHOWN = 0.02
const SAMPLES = [0, 1, 2, 3, 4, 5]
const SAMPLE_GAP_MS = 400

const MOVING_GRADIENT_BAND = { top: 0.76, bottom: 0.86 }

const settled = async (preview: Locator, name: string) => {
  await expect
    .poll(async () =>
      pixelDifference(
        await preview.screenshot(`${name}-first`),
        await preview.screenshot(`${name}-second`)
      )
    )
    .toBe(0)
  return preview.screenshot(name)
}

const expectSameVideoFrame = async (
  reference: string,
  preview: Locator,
  name: string
) => {
  for (const sample of SAMPLES) {
    expect(
      pictureDifference(
        reference,
        await preview.screenshot(`${name}-${sample}`),
        MOVING_GRADIENT_BAND
      )
    ).toBeLessThan(SAME_PICTURE)
    await setTimeout(SAMPLE_GAP_MS)
  }
}

const box = async (locator: Locator) => {
  const value = await locator.boundingBox()
  if (!value) throw new Error('The element has no box')
  return value
}

const center = (value: {
  x: number
  y: number
  width: number
  height: number
}) => ({
  x: Math.round(value.x + value.width / 2),
  y: Math.round(value.y + value.height / 2),
})
