import { test } from '@e2e-dev/mobile'
import { expect, type Locator } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import {
  createProject,
  freshApp,
  killAndRelaunch,
  pickSeeded,
  SEEDED,
} from './support/app.ts'
import { colorShare, pixelDifference } from './support/pixels.ts'
import { dragWithoutFling, scrubBy, selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('a small overlay dragged from its center moves, and one undo puts it back', async ({
  device,
  screen,
}) => {
  await screen.getByTestId('tool-overlay').tap()
  await pickSeeded(screen, SEEDED.logo)
  const overlay = screen.getByLabel(/^Overlay\. Drag to move it/)
  const before = await box(overlay)
  dragWithoutFling(device, center(before), {
    x: center(before).x - 150,
    y: center(before).y + 250,
  })
  await expect
    .poll(async () => (await box(overlay)).y - before.y)
    .toBeGreaterThan(150)
  await screen.getByRole('button', 'Undo').tap()
  await expect
    .poll(async () => Math.abs((await box(overlay)).y - before.y))
    .toBeLessThan(4)
  await expect(overlay).toBeVisible()
})

test('a keyframed text goes back to its first keyframe after scrubbing back', async ({
  device,
  screen,
}) => {
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByRole('button', 'Add keyframe').tap()
  await expect(screen.getByRole('button', 'Remove keyframe')).toBeVisible()
  const preview = screen.getByTestId('preview')
  const frame = await box(preview)
  const startFrame = await preview.screenshot('start')
  await scrubBy(screen, device, 2)
  const beforeMove = await preview.screenshot('before-move')
  dragWithoutFling(device, at(frame, 0.5, DEFAULT_TEXT_Y), at(frame, 0.5, 0.4))
  await expect
    .poll(async () =>
      pixelDifference(beforeMove, await preview.screenshot('moved'))
    )
    .toBeGreaterThan(MOVED)
  await scrubBy(screen, device, -4)
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:00 /)
  await expect
    .poll(async () =>
      pixelDifference(startFrame, await preview.screenshot('back'))
    )
    .toBeLessThan(SAME)
})

test('an edit made while paused shows without moving the playhead', async ({
  device,
  screen,
}) => {
  await scrubBy(screen, device, 1.5)
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue('00:01 / 00:08')
  const preview = screen.getByTestId('preview')
  const before = await preview.screenshot('before')
  await screen.getByTestId('tool-filters').tap()
  await screen.getByTestId('tool-filters.add').tap()
  await screen.getByTestId('filter-tab-classic').tap()
  await screen.getByRole('button', 'B&W').tap()
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('after'))
    )
    .toBeGreaterThan(0.03)
  await expect(timecode).toHaveValue('00:01 / 00:08')
  await expect(screen.getByRole('button', 'Play')).toBeVisible()
})

test('a clip fade in darkens the start of the clip in the preview', async ({
  device,
  screen,
}) => {
  await scrubBy(screen, device, 1.5)
  await expect(screen.getByTestId('timecode')).toHaveValue('00:01 / 00:08')
  const preview = screen.getByTestId('preview')
  const before = await preview.screenshot('before')
  await selectClipAt(screen, device, 0.5)
  await screen.getByTestId('tool-clip.fade').tap()
  const slider = await box(screen.getByLabel('Fade in', { exact: true }))
  const y = Math.round(slider.y + slider.height / 2)
  dragWithoutFling(
    device,
    { x: Math.round(slider.x + 4), y },
    { x: Math.round(slider.x + slider.width - 4), y }
  )
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('faded'))
    )
    .toBeGreaterThan(0.05)
})

test('thumbnails a power cut left empty are drawn again', async ({
  app,
  device,
  screen,
}) => {
  const timeline = screen.getByTestId('timeline')
  const drawn = (name: string) =>
    expect
      .poll(async () => colorShare(await timeline.screenshot(name)), {
        timeout: 40_000,
      })
      .toBeGreaterThan(THUMBNAILS)
  await drawn('first')
  await expect
    .poll(() => adb(device, 'shell', `su 0 ls ${DATA}/files/proxies`), {
      timeout: 60_000,
    })
    .toMatch(/^(?![\s\S]*tmp)(\S+\.mp4\s+){2}$/)
  await killAndRelaunch(app, device)
  await drawn('from-proxies')
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  adb(
    device,
    'shell',
    `su 0 sh -c 'for file in ${DATA}/cache/trimo-thumbnails/*; do : > $file; done'`
  )
  await killAndRelaunch(app, device)
  await drawn('again')
})

const DEFAULT_TEXT_Y = 0.8
const MOVED = 0.005
const SAME = 0.004
const THUMBNAILS = 0.05
const DATA = `/data/data/${PACKAGE}`

const at = (
  frame: { x: number; y: number; width: number; height: number },
  x: number,
  y: number
) => ({
  x: Math.round(frame.x + frame.width * x),
  y: Math.round(frame.y + frame.height * y),
})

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
