import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb } from './support/adb.ts'
import { exportToGallery } from './support/exports.ts'
import { openSeededProject, openSavedFixture } from './support/saved-project.ts'
import { openTool, selectClipAt } from './support/timeline.ts'

const EXPORT_TIMEOUT = 120_000
const WAV_BYTES_PER_SECOND = 48_000 * 2 * 2

test.describe('without captions', () => {
  test.beforeEach(async ({ app, device, screen }) => {
    await openSeededProject({ app, device, screen })
    await screen.getByTestId('export-settings').tap()
  })

  test('a GIF saves to the gallery and offers sharing', async ({
    device,
    screen,
  }) => {
    const previous = latestGif(device)
    await pickFormat(screen, 'GIF')
    await expect(screen.getByText('Width')).toBeVisible()
    await expect(screen.getByText('Resolution')).toBeHidden()
    await screen.getByLabel(/^320 px$/).tap()
    await screen.getByTestId('export-start').tap()
    await expect(screen.getByText('GIF saved to gallery')).toBeVisible({
      timeout: EXPORT_TIMEOUT,
    })
    await expect(screen.getByRole('button', 'Share')).toBeVisible()
    const saved = latestGif(device)
    expect(saved).toBeDefined()
    expect(saved).not.toBe(previous)
    await screen.getByRole('button', 'Done').tap()
    await expect(screen.getByTestId('timecode')).toBeVisible()
  })

  test('a WAV with loudness normalization reports the loudness it reached', async ({
    device,
    screen,
  }) => {
    await pickFormat(screen, 'Audio')
    await screen.getByLabel(/^WAV$/).tap()
    await expect(screen.getByText(/Uncompressed, 16-bit stereo/)).toBeVisible()
    await screen.getByLabel(/^Social, −14 LUFS/).tap()
    await screen.getByTestId('export-start').tap()
    await expect(screen.getByText(/^(Saved to Downloads)$/)).toBeVisible({
      timeout: EXPORT_TIMEOUT,
    })
    await expect(screen.getByTestId('export-loudness')).toHaveText(
      /Loudness -?\d+(\.\d+)? LUFS/
    )
    expect(latestDownload(device)).toMatch(/^Row: 0 _display_name=\S+\.wav$/m)
  })

  test('a size limit shows the estimate and the file stays under it', async ({
    device,
    screen,
  }) => {
    await expect(screen.getByText('Quality', { exact: true })).toBeVisible()
    await screen.getByTestId('export-advanced').tap()
    await expect(screen.getByText('Quality', { exact: true })).toBeHidden()
    await screen.getByText('10 MB', { exact: true }).tap()
    await expect(
      screen.getByText('Limiting the size can lower the quality.')
    ).toBeVisible()
    await screen.getByText('Custom', { exact: true }).tap()
    const custom = screen.getByTestId('export-size-custom')
    await custom.fill('')
    await expect(screen.getByTestId('export-start')).toBeDisabled()
    await custom.fill('8')
    await screen.scrollUntilVisible(screen.getByText(/Estimated size/))
    await exportToGallery(screen, EXPORT_TIMEOUT)
    expect(latestVideoBytes(device)).toBeLessThanOrEqual(8 * 1024 * 1024)
  })

  test('the subtitles option is unavailable without captions', async ({
    screen,
  }) => {
    await pickFormat(screen, 'Audio')
    await expect(screen.getByText('This project has no captions')).toBeVisible()
  })

  test('an FCPXML timeline is produced without rendering any video', async ({
    screen,
  }) => {
    await pickFormat(screen, 'FCPXML')
    await expect(screen.getByText(/Media files are not included/)).toBeVisible()
    await screen.getByTestId('export-start').tap()
    await expect(screen.getByText('Your timeline is ready')).toBeVisible({
      timeout: 30_000,
    })
    await expect(screen.getByRole('button', 'Share')).toBeVisible()
  })
})

test('audio exports with a reversed clip and a sped-up one', async ({
  app,
  device,
  screen,
}) => {
  await openSeededProject({ app, device, screen })
  const undo = screen.getByRole('button', 'Undo')
  await expect(undo).toBeDisabled()
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.reverse'))
  await expect(undo).toBeEnabled({ timeout: EXPORT_TIMEOUT })
  await openTool(screen, device, screen.getByTestId('tool-clip.speed'))
  await screen.getByText('2×').tap()
  await screen.getByRole('button', 'Done').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:06$/)
  await screen.getByTestId('export-settings').tap()
  await pickFormat(screen, 'Audio')
  await screen.getByLabel(/^WAV$/).tap()
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText(/^(Saved to Downloads)$/)).toBeVisible({
    timeout: EXPORT_TIMEOUT,
  })
  const seconds = latestDownloadBytes(device) / WAV_BYTES_PER_SECOND
  expect(Math.abs(seconds - 6)).toBeLessThan(0.3)
})

test.describe('with captions', () => {
  test.beforeEach(async ({ app, device, screen }) => {
    await openSavedFixture({ app, device, screen }, 'captions')
    await screen.getByTestId('export-settings').tap()
  })

  test('the captions are shared as a separate subtitle file', async ({
    device,
    screen,
  }) => {
    await screen.getByTestId('export-advanced').tap()
    const subtitles = screen.getByTestId('export-subtitles')
    await screen.scrollUntilVisible(subtitles)
    await subtitles.tap()
    await expect(screen.getByRole('menuitem', 'WebVTT (.vtt)')).toBeVisible()
    await screen.getByRole('menuitem', 'SRT (.srt)').tap()
    await expect
      .poll(() => adb(device, 'shell', 'dumpsys activity activities'))
      .toMatch(/ResumedActivity.*(Chooser|Resolver)Activity/)
    await device.back()
    await expect(subtitles).toBeVisible()
  })
})

const pickFormat = (screen: Screen, label: 'GIF' | 'Audio' | 'FCPXML') =>
  screen.getByRole('tab', label).tap()

const latestGif = (device: Device) =>
  /^Row: 0 _id=(\d+), _display_name=.+\.gif$/im.exec(
    adb(
      device,
      'shell',
      `content query --uri content://media/external/images/media --projection _id:_display_name --where "mime_type='image/gif'" --sort "_id DESC"`
    )
  )?.[1]

const latestDownload = (device: Device) =>
  adb(
    device,
    'shell',
    `content query --uri content://media/external/downloads --projection _display_name --where "relative_path LIKE 'Download/Trimo%'" --sort "date_added DESC"`
  )

const latestDownloadBytes = (device: Device) =>
  Number(
    /_size=(\d+)/.exec(
      adb(
        device,
        'shell',
        `content query --uri content://media/external/downloads --projection _size --where "relative_path LIKE 'Download/Trimo%'" --sort "date_added DESC"`
      )
    )?.[1]
  )

const latestVideoBytes = (device: Device) =>
  Number(
    /_size=(\d+)/.exec(
      adb(
        device,
        'shell',
        `content query --uri content://media/external/video/media --projection _size --where "relative_path LIKE 'Movies/Trimo%'" --sort "date_added DESC"`
      )
    )?.[1] ?? Number.POSITIVE_INFINITY
  )
