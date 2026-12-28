import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb, latestExportMs, PACKAGE } from './support/adb.ts'
import { exportToGallery, probe, pullLatestExport } from './support/exports.ts'
import { openSeededProject } from './support/saved-project.ts'
import { openTool, selectClipAt } from './support/timeline.ts'

const LONGER_THAN_THE_STALL_LIMIT_S = 40

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
})

test(
  'an export frozen by going home continues and finishes when you come back',
  { timeout: 360_000 },
  async ({ device, screen }) => {
    await growTo24Seconds(device, screen)
    const saved = savedExports(device)
    await screen.getByTestId('export-start').tap()
    await expect(screen.getByText(/^Exporting… [1-9]\d?%$/)).toBeVisible({
      timeout: 30_000,
    })
    goHomeAfterAnotherApp(device)
    await expect.poll(() => isFrozen(device), { timeout: 150_000 }).toBe(true)
    adb(device, 'shell', `sleep ${LONGER_THAN_THE_STALL_LIMIT_S}`)
    expect(savedExports(device)).toBe(saved)

    adb(
      device,
      'shell',
      `am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${PACKAGE}/.MainActivity`
    )
    await expect(
      screen.getByText('Saved to gallery').or(screen.getByText('Try again'))
    ).toBeVisible({ timeout: 150_000 })
    await expect(screen.getByText('Saved to gallery')).toBeVisible()
    expect(Math.abs(latestExportMs(device) - 24_000)).toBeLessThan(200)
    const frames = Number(
      probe(
        pullLatestExport(device),
        'stream=nb_read_packets',
        '-count_packets',
        '-select_streams',
        'v:0'
      )
    )
    expect(Math.abs(frames - 24 * 30)).toBeLessThan(10)
  }
)

test('cancelling an export leaves the next one free to finish', async ({
  screen,
}) => {
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText(/^Exporting… [1-9]\d?%$/)).toBeVisible({
    timeout: 30_000,
  })
  await screen.getByRole('button', 'Cancel').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible()
  await exportToGallery(screen)
  await screen.getByRole('button', 'Done').tap()
  await exportToGallery(screen)
})

const growTo24Seconds = async (device: Device, screen: Screen) => {
  await selectClipAt(screen, device, 0.5)
  for (const seconds of [12, 16, 20, 24]) {
    await openTool(screen, device, screen.getByTestId('tool-clip.duplicate'))
    await expect(screen.getByTestId('timecode')).toHaveValue(
      new RegExp(` / 00:${seconds}$`)
    )
  }
}

const savedExports = (device: Device) =>
  adb(device, 'shell', 'ls /sdcard/Movies/Trimo 2>/dev/null || true')
    .split('\n')
    .filter((name) => name.endsWith('.mp4')).length

const goHomeAfterAnotherApp = (device: Device) =>
  adb(
    device,
    'shell',
    'input keyevent KEYCODE_HOME && sleep 1 && am start -W -a android.settings.SETTINGS && sleep 1 && input keyevent KEYCODE_HOME'
  )

const isFrozen = (device: Device) =>
  adb(
    device,
    'shell',
    `su 0 sh -c 'cat $(find /sys/fs/cgroup -path "*pid_$(pidof ${PACKAGE})/cgroup.events")'`
  ).includes('frozen 1')
