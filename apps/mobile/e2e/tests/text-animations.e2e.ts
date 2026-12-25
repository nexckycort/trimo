import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Locator, type Screen } from 'e2e'
import { PNG } from 'pngjs'
import { adb, density } from './support/adb.ts'
import { box, killAndRelaunch } from './support/app.ts'
import { pullLatestExport } from './support/exports.ts'
import { whiteShare } from './support/pixels.ts'
import { openSeededProject } from './support/seeded-project.ts'
import { dragWithoutFling, openTool, scrubBy } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('textbox', 'Text').fill('MMMM MMMM MMMM')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
})

test('entrance, loop and exit combine, survive a restart and are removed without touching the text', async ({
  app,
  device,
  screen,
}) => {
  await openTool(screen, device, screen.getByTestId('tool-text.animation'))
  await chooseKind(screen, device, 'in', 'typewriter')
  await screen.getByRole('switch', 'Blinking cursor').tap()
  await screen.getByRole('tab', 'Out').tap()
  await chooseKind(screen, device, 'out', 'fade')
  await screen.getByRole('tab', 'Loop').tap()
  await chooseKind(screen, device, 'loop', 'pulse')
  await killAndRelaunch(app, device)
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await expect(kind(screen, 'in', 'typewriter')).toBeSelected()
  await expect(screen.getByRole('switch', 'Blinking cursor')).toBeChecked()
  await screen.getByRole('tab', 'Loop').tap()
  await expect(kind(screen, 'loop', 'pulse')).toBeSelected()
  await chooseKind(screen, device, 'loop', 'none')
  await screen.getByRole('tab', 'Out').tap()
  await expect(kind(screen, 'out', 'fade')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-text.edit').tap()
  await expect(screen.getByRole('textbox', 'Text')).toHaveValue(
    'MMMM MMMM MMMM'
  )
})

test('playing an animation stops after it, even when its panel is closed', async ({
  device,
  screen,
}) => {
  await openTool(screen, device, screen.getByTestId('tool-text.animation'))
  await chooseKind(screen, device, 'in', 'typewriter')
  await screen.getByRole('button', 'Done').tap()
  await expect(screen.getByRole('button', 'Play')).toBeVisible({
    timeout: 10_000,
  })
  expect(await screen.getByTestId('timecode').inputValue()).toMatch(
    /^00:0[12] /
  )
})

test('every preview plays its own animation from the start to the end', async ({
  device,
  screen,
}) => {
  const preview = async (tab: 'In' | 'Loop', rest: RegExp) => {
    await screen.getByRole('tab', tab).tap()
    await screen.getByRole('button', 'Preview').tap()
    await setTimeout(LOOP_PREVIEW_MS)
    await expect(screen.getByRole('button', 'Play')).toBeVisible()
    await expect(screen.getByTestId('timecode')).toHaveValue(rest)
  }
  await openTool(screen, device, screen.getByTestId('tool-text.animation'))
  await chooseKind(screen, device, 'in', 'fade')
  await screen.getByRole('tab', 'Loop').tap()
  await chooseKind(screen, device, 'loop', 'pulse')
  await preview('Loop', /^00:02 /)
  await preview('Loop', /^00:02 /)
  await preview('In', /^00:0[01] /)
  await preview('Loop', /^00:02 /)
})

test('the typewriter options can be reached above the navigation bar', async ({
  device,
  screen,
}) => {
  await openTool(screen, device, screen.getByTestId('tool-text.animation'))
  await chooseKind(screen, device, 'in', 'typewriter')
  const duration = await box(screen.getByRole('button', 'Preview'))
  const x = duration.x - 60 * density(device)
  dragWithoutFling(
    device,
    { x: Math.round(x), y: Math.round(duration.y + duration.height) },
    { x: Math.round(x), y: Math.round(duration.y - 2 * duration.height) }
  )
  const letter = await box(screen.getByRole('radio', 'Letter'))
  const height = Number(
    /(\d+)x(\d+)\s*$/.exec(adb(device, 'shell', 'wm', 'size'))?.[2]
  )
  expect(height - letter.y - letter.height).toBeGreaterThan(
    GESTURE_CLEARANCE_DP * density(device)
  )
})

test('a typewriter text is whole when it ends, and scrubbing back types it again', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await openTool(screen, device, screen.getByTestId('tool-text.animation'))
  await chooseKind(screen, device, 'in', 'typewriter')
  await screen.getByRole('button', 'Done').tap()
  await device.back()
  await expect(screen.getByRole('button', 'Delete text')).toBeHidden()
  await expect(screen.getByRole('button', 'Play')).toBeVisible()
  await scrubBy(screen, device, -4)
  await expect.poll(() => ink(preview, 'start')).toBeLessThan(HIDDEN)
  await scrubBy(screen, device, 2.5)
  await expect.poll(() => ink(preview, 'typed')).toBeGreaterThan(WHOLE)
  await scrubBy(screen, device, -4)
  await expect.poll(() => ink(preview, 'again')).toBeLessThan(HIDDEN)
})

test('an animated text looks the same in the export as in the preview', async ({
  device,
  screen,
}) => {
  await openTool(screen, device, screen.getByTestId('tool-text.animation'))
  await chooseKind(screen, device, 'in', 'typewriter')
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 90_000,
  })
  const file = pullLatestExport(device)
  const [start, middle, whole] = [0, 0.4, 2].map((at) => exportedInk(file, at))
  expect(start!).toBeLessThan(HIDDEN)
  expect(middle!).toBeGreaterThan(start!)
  expect(whole!).toBeGreaterThan(middle!)
  expect(whole!).toBeGreaterThan(WHOLE)
})

const LOOP_PREVIEW_MS = 2_500
const GESTURE_CLEARANCE_DP = 40
const HIDDEN = 0.02
const WHOLE = 0.1
const BAND = { top: 0.77, height: 0.06 }

const kind = (screen: Screen, phase: 'in' | 'out' | 'loop', id: string) =>
  screen.getByTestId(`text-animation-${phase}-${id}`)

const chooseKind = async (
  screen: Screen,
  device: Device,
  phase: 'in' | 'out' | 'loop',
  id: string
) => {
  const option = kind(screen, phase, id)
  await openTool(
    screen,
    device,
    option,
    screen.getByTestId(`text-animation-${phase}-none`)
  )
  await expect(option).toBeSelected()
}

const ink = async (preview: Locator, name: string) =>
  inkOf(await preview.screenshot(name))

const exportedInk = (video: string, seconds: number) => {
  const frame = join(dirname(video), `${seconds}.png`)
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-ss',
    String(seconds),
    '-i',
    video,
    '-frames:v',
    '1',
    frame,
  ])
  return inkOf(frame)
}

const inkOf = (file: string) => {
  const png = PNG.sync.read(readFileSync(file))
  const width = Math.round((png.height * 9) / 16)
  return whiteShare(file, {
    x: Math.round((png.width - width) / 2 + width * 0.1),
    y: Math.round(png.height * BAND.top),
    width: Math.round(width * 0.8),
    height: Math.round(png.height * BAND.height),
  })
}
