import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Locator, type Screen } from 'e2e'
import { adb, density, PACKAGE } from './support/adb.ts'
import { box } from './support/app.ts'
import { pixelDifference, whiteShare } from './support/pixels.ts'
import { openSeededProject } from './support/saved-project.ts'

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
  const waiting = await prompter.screenshot('waiting')
  await screen.getByRole('button', 'Record').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[4-7] \/ /)
  const scrolled = await prompter.screenshot('scrolled')
  expect(whiteShare(scrolled, area)).toBeLessThan(whiteShare(waiting, area) / 2)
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
  const waiting = await prompter.screenshot('long-waiting')
  await screen.getByRole('button', 'Record').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[4-7] \/ /)
  const scrolled = await prompter.screenshot('long-scrolled')
  expect(whiteShare(scrolled, area)).toBeGreaterThan(
    whiteShare(waiting, area) * 0.6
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
  adb(device, 'shell', 'input', 'text', text.replaceAll(' ', '%s'))
  await expect(script).toHaveValue(text, { timeout: 30_000 })
  await expect(async () => {
    if (await script.isVisible()) await device.back()
    await expect(script).toBeHidden({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
  await expect(screen.getByTestId('voice-over-prompter')).toBeVisible()
}

const areaOf = async (prompter: Locator) => {
  const { width, height } = await box(prompter)
  return { x: 0, y: 0, width: Math.floor(width), height: Math.floor(height) }
}
