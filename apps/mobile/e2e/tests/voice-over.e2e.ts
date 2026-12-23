import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, density, PACKAGE } from './support/adb.ts'
import { box, createProject, freshApp } from './support/app.ts'
import { pixelDifference, whiteShare } from './support/pixels.ts'

const SCRIPT = 'read these words aloud while the video plays behind them'
const GESTURE_CLEARANCE_DP = 40
const VIDEO_MOVED = 0.01

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  adb(
    device,
    'shell',
    'pm',
    'grant',
    PACKAGE,
    'android.permission.RECORD_AUDIO'
  )
  await createProject(screen)
  await screen.getByTestId('tool-audio').tap()
  await screen.getByTestId('tool-audio.voiceOver').tap()
  await expect(screen.getByRole('button', 'Record')).toBeVisible()
})

test('the teleprompter scrolls over the moving video until the voice-over ends with it', async ({
  device,
  screen,
}) => {
  const script = screen.getByRole('textbox', 'Script')
  const prompter = screen.getByTestId('voice-over-prompter')
  await screen.getByRole('button', 'Show the teleprompter').tap()
  await script.tap()
  adb(device, 'shell', 'input', 'text', SCRIPT.replaceAll(' ', '%s'))
  await expect(script).toHaveValue(SCRIPT)
  await expect(async () => {
    if (await script.isVisible()) await device.back()
    await expect(script).toBeHidden({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
  await expect(prompter).toBeVisible()

  const { width, height } = await box(prompter)
  const area = {
    x: 0,
    y: 0,
    width: Math.floor(width),
    height: Math.floor(height),
  }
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
