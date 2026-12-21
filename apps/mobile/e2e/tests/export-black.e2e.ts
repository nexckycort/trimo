import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type Device } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { seed4kVideo } from './support/4k-media.ts'
import { adb } from './support/adb.ts'
import { createProject, freshApp, SEEDED } from './support/app.ts'
import {
  cutOutMiddle,
  scrubBy,
  selectClipAt,
  tapTimeline,
} from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('deleting the middle of a split exports both remaining clips without black gaps', async ({
  device,
  screen,
}) => {
  await cutOutMiddle(screen, device)
  await expectExportWithoutBlack(device, screen)
})

test('a split with a fade transition exports video beyond the cut', async ({
  device,
  screen,
}) => {
  await scrubBy(screen, device, 2)
  await selectClipAt(screen, device, 0.5)
  await screen.getByTestId('tool-clip.split').tap()
  await device.back()
  await expect(screen.getByTestId('tool-media')).toBeVisible()
  await tapTimeline(screen, device, 0)
  await expect(screen.getByRole('heading', 'Transition')).toBeVisible()
  await screen.getByRole('button', 'Fade').tap()
  await expect(screen.getByRole('button', 'Fade')).toBeSelected()
  await device.back()
  await expectExportWithoutBlack(device, screen)
})

test('switching an edited project to 4K exports video past the cut', async ({
  device,
  screen,
}) => {
  await screen.getByRole('button', 'Close').tap()
  seed4kVideo(device)
  await createProject(screen, [/Jan 1, 2030,? 12:03(?::00)? AM/, SEEDED.b])
  await cutOutMiddle(screen, device)
  await screen.getByTestId('export-settings').tap()
  await screen.getByText('4K', { exact: true }).tap()
  await expect(screen.getByLabel('Export settings, 4K')).toBeVisible()
  await screen.getByTestId('export-settings').tap()
  await expectExportWithoutBlack(device, screen)
})

const expectExportWithoutBlack = async (device: Device, screen: Screen) => {
  const seconds = (await screen.getByTestId('timecode').inputValue())
    .split(' / ')[1]!
    .split(':')
    .map(Number)
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 90_000,
  })
  const name = adb(device, 'shell', 'ls', '-t', '/sdcard/Movies/Trimo')
    .trim()
    .split('\n')[0]!
  const file = join(mkdtempSync(join(tmpdir(), 'trimo-export-')), 'export.mp4')
  adb(device, 'pull', `/sdcard/Movies/Trimo/${name}`, file)
  const duration = Number(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=duration',
        '-of',
        'default=nw=1:nk=1',
        file,
      ],
      { encoding: 'utf8' }
    )
  )
  expect(Math.round(duration * 30)).toBeGreaterThanOrEqual(
    (seconds[0]! * 60 + seconds[1]!) * 30 - 1
  )
  const decoded = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-i',
      file,
      '-vf',
      'blackdetect=d=0.2:pix_th=0.05',
      '-an',
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' }
  )
  expect(decoded.status).toBe(0)
  expect(decoded.stderr).not.toContain('black_start:')
}
