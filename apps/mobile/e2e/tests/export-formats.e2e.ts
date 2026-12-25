import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb } from './support/adb.ts'
import { freshApp } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'
import { openSeededProject } from './support/seeded-project.ts'

const EXPORT_TIMEOUT = 120_000

test.describe('without captions', () => {
  test.beforeEach(async ({ app, device, screen }) => {
    await openSeededProject({ app, device, screen })
    await screen.getByTestId('export-settings').tap()
  })

  test('a GIF saves to the gallery and offers sharing', async ({
    device,
    screen,
  }) => {
    await pickFormat(screen, 'GIF')
    await expect(screen.getByText('Width')).toBeVisible()
    await expect(screen.getByText('Resolution')).toBeHidden()
    await screen.getByLabel(/^320 px$/).tap()
    await screen.getByTestId('export-start').tap()
    await expect(screen.getByText('GIF saved to gallery')).toBeVisible({
      timeout: EXPORT_TIMEOUT,
    })
    await expect(screen.getByRole('button', 'Share')).toBeVisible()
    expect(latestImage(device, 'image/gif')).toContain('.gif')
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
    await screen.getByLabel(/^Streaming, −14 LUFS/).tap()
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
    await screen.getByLabel(/^10 MB$/).tap()
    await expect(screen.getByText('Lowers the quality to fit')).toBeVisible()
    await screen.getByLabel(/^Custom$/).tap()
    await screen.getByTestId('export-size-custom').fill('8')
    await screen.scrollUntilVisible(screen.getByText(/Estimated file size/))
    await screen.getByTestId('export-start').tap()
    await expect(screen.getByText('Saved to gallery')).toBeVisible({
      timeout: EXPORT_TIMEOUT,
    })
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

test.describe('with captions', () => {
  test.beforeEach(async ({ app, device, screen }) => {
    await freshApp({ app, device, screen })
    await openFixtureProject(device, screen, 'captions')
    await screen.getByTestId('export-settings').tap()
  })

  test('the video export also hands over the subtitle files', async ({
    screen,
  }) => {
    await screen.getByRole('switch', 'Also save subtitles').tap()
    await screen.getByLabel(/^Both$/).tap()
    await screen.getByTestId('export-start').tap()
    await expect(screen.getByText('Saved to gallery')).toBeVisible({
      timeout: EXPORT_TIMEOUT,
    })
    await expect(screen.getByRole('button', 'Share .srt')).toBeVisible()
    await expect(screen.getByRole('button', 'Share .vtt')).toBeVisible()
    await expect(screen.getByRole('button', 'Share')).toBeVisible()
  })
})

const pickFormat = (screen: Screen, label: 'GIF' | 'Audio' | 'FCPXML') =>
  screen.getByRole('radio', label).tap()

const latestImage = (device: Device, mimeType: string) =>
  adb(
    device,
    'shell',
    `content query --uri content://media/external/images/media --projection _display_name --where "mime_type='${mimeType}'" --sort "date_added DESC"`
  )

const latestDownload = (device: Device) =>
  adb(
    device,
    'shell',
    `content query --uri content://media/external/downloads --projection _display_name --where "relative_path LIKE 'Download/Trimo%'" --sort "date_added DESC"`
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
