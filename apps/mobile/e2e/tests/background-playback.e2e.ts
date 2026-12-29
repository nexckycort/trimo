import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import { openSavedFixture } from './support/saved-project.ts'

const LEAVING = {
  'going home': 'input keyevent KEYCODE_HOME',
  'turning the screen off': 'input keyevent KEYCODE_SLEEP',
}

test.beforeEach(async ({ app, device, screen }) => {
  await openSavedFixture({ app, device, screen }, 'rough-cut')
})

test.afterEach(({ device }) => {
  wake(device)
})

for (const [leaving, command] of Object.entries(LEAVING))
  test(`${leaving} pauses the video where it was`, async ({
    device,
    screen,
  }) => {
    const timecode = screen.getByTestId('timecode')
    await playUntilHeard(device, screen)
    adb(device, 'shell', command)
    await expect.poll(() => soundsPlaying(device)).toBe(false)

    comeBack(device)
    await expect(screen.getByRole('button', 'Play')).toBeVisible()
    const paused = await timecode.inputValue()
    expect(paused).toMatch(/^00:0[1-6] \/ 00:08$/)

    await screen.getByRole('button', 'Play').tap()
    await expect.poll(() => soundsPlaying(device)).toBe(true)
    await expect(timecode).not.toHaveValue(paused)
    await expect(timecode).toHaveValue('00:08 / 00:08', { timeout: 20_000 })
    await expect(screen.getByRole('button', 'Play')).toBeVisible()
  })

test('opening the notification shade keeps the video playing', async ({
  device,
  screen,
}) => {
  await playUntilHeard(device, screen)
  adb(device, 'shell', 'cmd statusbar expand-notifications && sleep 1')
  expect(soundsPlaying(device)).toBe(true)
  adb(device, 'shell', 'cmd statusbar collapse')
  await expect(screen.getByTestId('timecode')).toHaveValue('00:08 / 00:08', {
    timeout: 20_000,
  })
})

test('a voice-over interrupted by going home keeps what was recorded', async ({
  device,
  screen,
}) => {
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
  await screen.getByRole('button', 'Record').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[2-5] \/ /)
  adb(device, 'shell', LEAVING['going home'])
  await expect.poll(() => soundsPlaying(device)).toBe(false)

  comeBack(device)
  await expect(screen.getByTestId('tool-audio.split')).toBeVisible()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[2-6] \/ /)
})

const playUntilHeard = async (device: Device, screen: Screen) => {
  await screen.getByRole('button', 'Play').tap()
  await expect.poll(() => soundsPlaying(device)).toBe(true)
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[1-4] \/ /)
}

const soundsPlaying = (device: Device) => {
  const pid = adb(device, 'shell', 'pidof', PACKAGE).trim()
  return new RegExp(`u/pid:\\d+/${pid} state:started`).test(
    adb(device, 'shell', 'dumpsys', 'audio')
  )
}

const wake = (device: Device) =>
  adb(device, 'shell', 'input keyevent KEYCODE_WAKEUP && wm dismiss-keyguard')

const comeBack = (device: Device) => {
  wake(device)
  adb(
    device,
    'shell',
    `am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${PACKAGE}/.MainActivity`
  )
}
