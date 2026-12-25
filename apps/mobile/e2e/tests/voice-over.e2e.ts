import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Locator, type Screen } from 'e2e'
import { adb, density, PACKAGE } from './support/adb.ts'
import { box } from './support/app.ts'
import { pixelDifference, whiteShare } from './support/pixels.ts'
import { openSeededProject } from './support/saved-project.ts'
import { captureArea } from './support/screen-capture.ts'

const SCRIPT = 'read these words aloud while the video plays behind them'
const LONG_SCRIPT = Array.from({ length: 5 }, () => SCRIPT).join(' ')
const GESTURE_CLEARANCE_DP = 40
const VIDEO_MOVED = 0.01

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  adb(
    device,
    'shell',
    'pm',
    'grant',
    PACKAGE,
    'android.permission.RECORD_AUDIO'
  )
  await screen.getByTestId('tool-audio').tap()
  await screen.getByTestId('tool-audio.voiceOver').tap()
  await expect(screen.getByRole('button', 'Record')).toBeVisible()
})

test('the teleprompter scrolls over the moving video until the voice-over ends with it', async ({
  device,
  screen,
}) => {
  const prompter = screen.getByTestId('voice-over-prompter')
  await writeScript({ device, screen, text: SCRIPT })
  const area = await areaOf(prompter)
  const whole = { ...area, x: 0, y: 0 }
  const waiting = captureArea(device, area, 'waiting')
  await screen.getByRole('button', 'Record').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[4-7] \/ /)
  const scrolled = captureArea(device, area, 'scrolled')
  expect(whiteShare(scrolled, whole)).toBeLessThan(
    whiteShare(waiting, whole) / 2
  )
  expect(pixelDifference(waiting, scrolled)).toBeGreaterThan(VIDEO_MOVED)

  await expect(screen.getByTestId('tool-audio.split')).toBeVisible({
    timeout: 30_000,
  })
  await expect(prompter).toBeHidden()
})

test('a script longer than the teleprompter keeps showing text as it scrolls', async ({
  device,
  screen,
}) => {
  const prompter = screen.getByTestId('voice-over-prompter')
  await writeScript({ device, screen, text: LONG_SCRIPT })
  const area = await areaOf(prompter)
  const whole = { ...area, x: 0, y: 0 }
  const waiting = captureArea(device, area, 'long-waiting')
  await screen.getByRole('button', 'Record').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[4-7] \/ /)
  const scrolled = captureArea(device, area, 'long-scrolled')
  expect(whiteShare(scrolled, whole)).toBeGreaterThan(
    whiteShare(waiting, whole) * 0.6
  )
})

test('the voice-over controls stay clear of the system gesture bar', async ({
  device,
  screen,
}) => {
  const mute = await box(screen.getByRole('switch', 'Mute video'))
  const height = Number(
    /(\d+)x(\d+)\s*$/.exec(adb(device, 'shell', 'wm', 'size'))?.[2]
  )
  expect(height - mute.y - mute.height).toBeGreaterThan(
    GESTURE_CLEARANCE_DP * density(device)
  )
})

const writeScript = async ({
  device,
  screen,
  text,
}: {
  device: Device
  screen: Screen
  text: string
}) => {
  const script = screen.getByRole('textbox', 'Script')
  await screen.getByRole('button', 'Show the teleprompter').tap()
  await script.tap()
  await script.fill(text)
  await expect(script).toHaveValue(text)
  await expect(async () => {
    if (await script.isVisible()) await device.back()
    await expect(script).toBeHidden({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
  await expect(screen.getByTestId('voice-over-prompter')).toBeVisible()
}

const areaOf = async (prompter: Locator) => {
  const { x, y, width, height } = await box(prompter)
  return {
    x: Math.ceil(x),
    y: Math.ceil(y),
    width: Math.floor(width) - 1,
    height: Math.floor(height) - 1,
  }
}
