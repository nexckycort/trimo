import { type Device, test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, density, PACKAGE } from './support/adb.ts'
import { box, killAndRelaunch, pickSeeded, SEEDED } from './support/app.ts'
import {
  centerBrightness,
  colorShare,
  pictureDifference,
  pixelDifference,
  whiteShare,
} from './support/pixels.ts'
import { openSeededProject } from './support/seeded-project.ts'
import {
  dragWithoutFling,
  openTool,
  scrubBy,
  selectClipAt,
  timelinePoint,
} from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
})

test.afterEach(({ device }) => {
  adb(device, 'shell', 'wm', 'size', 'reset')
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

test('typing in a new text replaces its sample words', async ({
  device,
  screen,
}) => {
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  const field = screen.getByRole('textbox', 'Text')
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('Your text')
  adb(device, 'shell', 'input', 'text', 'Hola')
  await expect(field).toHaveValue('Hola')
})

test('a new text shows its tools instead of opening the templates', async ({
  screen,
}) => {
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
  await expect(screen.getByRole('button', 'Delete text')).toBeVisible()
  await expect(screen.getByTestId('tool-text.templates')).toBeVisible()
  await expect(screen.getByTestId('tool-text.font')).toBeVisible()
  await expect(screen.getByRole('button', 'Impact')).toBeHidden()
})

test('a text template keeps the selected text and its handles in place', async ({
  screen,
}) => {
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
  const remove = screen.getByRole('button', 'Delete text')
  const duplicate = screen.getByRole('button', 'Duplicate text')
  const edit = screen.getByRole('button', 'Edit text').first()
  await expect(remove).toBeVisible()
  await screen.getByTestId('tool-text.templates').tap()
  for (const template of ['Impact', 'Title']) {
    await screen.getByRole('button', template).tap()
    await expect(screen.getByRole('button', template)).toBeSelected()
    await expect
      .poll(async () => (await box(edit)).x - (await box(remove)).x)
      .toBeGreaterThan(100)
    await expect
      .poll(async () => (await box(duplicate)).y - (await box(remove)).y)
      .toBeGreaterThan(30)
  }
})

test('a keyframed text goes back to its first keyframe after scrubbing back', async ({
  device,
  screen,
}) => {
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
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
      pictureDifference(startFrame, await preview.screenshot('back'))
    )
    .toBeLessThan(SAME_PICTURE)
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

test('a clip fade in starts the clip from black in the preview', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await expect
    .poll(async () => centerBrightness(await preview.screenshot('before')))
    .toBeGreaterThan(LIT)
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.fade'))
  const fadeIn = screen.getByRole('slider', /^Fade in/)
  await expect(async () =>
    expect((await box(fadeIn)).y).toBe((await box(fadeIn)).y)
  ).toPass({ timeout: 10_000 })
  const slider = await box(fadeIn)
  const y = Math.round(slider.y + slider.height / 2)
  dragWithoutFling(
    device,
    { x: Math.round(slider.x + 4), y },
    { x: Math.round(slider.x + slider.width - 4), y }
  )
  await expect(screen.getByRole('slider', 'Fade in, 4.0 s')).toBeVisible()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:00 /)
  await expect
    .poll(async () => centerBrightness(await preview.screenshot('faded')))
    .toBeLessThan(BLACK)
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

test('the filter cards and Apply to all fit a short screen', async ({
  device,
  screen,
}) => {
  shortScreen(device)
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.filters'))
  const applyAll = await box(screen.getByRole('button', 'Apply to all'))
  const cards = await Promise.all(
    (await screen.getByTestId(FILTER_CARD).all()).map(box)
  )
  expect(cards.length).toBeGreaterThanOrEqual(4)
  cards.forEach((card) => {
    expect(Math.abs(card.width - card.height)).toBeLessThan(3)
    expect(card.y + card.height).toBeLessThanOrEqual(applyAll.y)
  })
  expect(applyAll.y + applyAll.height).toBeLessThanOrEqual(SHORT_SCREEN.height)
  const filter = (await screen.getByTestId(FILTER_CARD).all())[1]!
  await filter.tap()
  await expect(filter).toBeSelected()
  await expect(screen.getByRole('button', 'Remove from favorites')).toBeHidden()
})

test('the Adjust tool shows its icons, slider and buttons on a short screen', async ({
  device,
  screen,
}) => {
  shortScreen(device)
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.adjust'))
  const icons = await box(screen.getByTestId('adjust-brightness'))
  const slider = await box(screen.getByRole('slider', /^Brightness/))
  const reset = await box(screen.getByRole('button', 'Reset'))
  expect(icons.y + icons.height).toBeLessThanOrEqual(slider.y)
  expect(slider.y + slider.height).toBeLessThanOrEqual(reset.y)
  expect(reset.y + reset.height).toBeLessThanOrEqual(SHORT_SCREEN.height)
})

test('the cut a split makes is a white button', async ({ device, screen }) => {
  await scrubBy(screen, device, 2)
  await selectClipAt(screen, device, 0.5)
  await screen.getByTestId('tool-clip.split').tap()
  await device.back()
  await expect(screen.getByTestId('tool-media')).toBeVisible()
  const timeline = screen.getByTestId('timeline')
  const frame = await box(timeline)
  const shot = await timeline.screenshot('cut')
  const cut = await timelinePoint(screen, device, 0)
  const dp = density(device)
  const whiteFrom = (offsetDp: number) =>
    whiteShare(shot, {
      x: Math.round(cut.x - frame.x + offsetDp * dp),
      y: Math.round(cut.y - frame.y - 8 * dp),
      width: Math.round(4 * dp),
      height: Math.round(16 * dp),
    })
  expect(whiteFrom(-9)).toBeGreaterThan(WHITE)
  expect(whiteFrom(5)).toBeGreaterThan(WHITE)
})

const shortScreen = (device: Device) =>
  adb(
    device,
    'shell',
    'wm',
    'size',
    `${SHORT_SCREEN.width}x${SHORT_SCREEN.height}`
  )

const SHORT_SCREEN = { width: 1080, height: 1700 }
const FILTER_CARD = /^filter-(?!tab-|search)[a-zA-Z]+$/
const WHITE = 0.9
const LIT = 80
const BLACK = 20

const DEFAULT_TEXT_Y = 0.8
const MOVED = 0.005
const SAME_PICTURE = 0.02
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

const center = (value: {
  x: number
  y: number
  width: number
  height: number
}) => ({
  x: Math.round(value.x + value.width / 2),
  y: Math.round(value.y + value.height / 2),
})
