import { execFileSync } from 'node:child_process'
import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import {
  createProject,
  freshApp,
  killAndRelaunch,
  SEEDED,
} from './support/app.ts'
import { exportToGallery, pullLatestExport } from './support/exports.ts'
import {
  AUDIO_LANE,
  openTool,
  scrubBy,
  tapTimeline,
} from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen, [SEEDED.a])
})

test('effects are searched, listened to and kept as favorites', async ({
  app,
  device,
  screen,
}) => {
  await openSounds(screen, device)
  await screen.getByTestId('sound-search').fill('cork')
  await expect(screen.getByTestId('sound-pop-soft')).toBeHidden()
  await expect(screen.getByTestId('sound-pop-cork')).toBeVisible()
  await screen.getByTestId('sound-pop-cork').tap()
  await screen.getByTestId('sound-pop-cork-favorite').tap()
  await killAndRelaunch(app, device)
  await expect(screen.getByRole('heading', 'Sound effects')).toBeVisible({
    timeout: 30_000,
  })
  await screen.getByTestId('sound-tab-favorites').tap()
  await expect(screen.getByTestId('sound-pop-cork')).toBeVisible()
  await expect(screen.getByTestId('sound-pop-soft')).toBeHidden()
})

test('an effect lands at the playhead, is duplicated and is heard in the export', async ({
  device,
  screen,
}) => {
  await screen.getByRole('button', 'Mute clip audio').tap()
  await scrubBy(screen, device, 2)
  await openSounds(screen, device)
  await screen.getByTestId('sound-search').fill('typew')
  await screen.getByTestId('sound-typing-typewriter-add').tap()
  await screen.getByRole('button', 'Done').tap()
  await tapTimeline(screen, device, 0.2, AUDIO_LANE)
  await expect(screen.getByTestId('tool-audio.volume')).toBeVisible()
  await openTool(screen, device, screen.getByTestId('tool-audio.duplicate'))
  await exportToGallery(screen)
  const file = pullLatestExport(device)
  expect(loudness(file, 0, 1.5)).toBeLessThan(SILENT_DB)
  expect(loudness(file, 1.8, 1)).toBeGreaterThan(SILENT_DB)
  expect(loudness(file, 4.8, 1)).toBeGreaterThan(SILENT_DB)
})

const SILENT_DB = -60

const openSounds = async (screen: Screen, device: Device) => {
  await screen.getByTestId('tool-audio').tap()
  await openTool(screen, device, screen.getByTestId('tool-audio.sounds'))
  await expect(screen.getByRole('heading', 'Sound effects')).toBeVisible()
}

const loudness = (video: string, from: number, seconds: number) => {
  const samples = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-ss',
      String(from),
      '-t',
      String(seconds),
      '-i',
      video,
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-f',
      'f32le',
      '-',
    ],
    { maxBuffer: 1 << 28 }
  )
  const values = new Float32Array(
    samples.buffer.slice(
      samples.byteOffset,
      samples.byteOffset + samples.byteLength - (samples.byteLength % 4)
    )
  )
  expect(values.length).toBeGreaterThan(0)
  return (
    10 *
    Math.log10(
      values.reduce((sum, value) => sum + value * value, 1e-12) / values.length
    )
  )
}
