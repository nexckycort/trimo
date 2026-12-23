import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { latestExportMs } from './support/adb.ts'
import { createProject, freshApp } from './support/app.ts'
import { centerBrightness } from './support/pixels.ts'
import {
  openTool,
  scrubBy,
  selectClipAt,
  tapTimeline,
} from './support/timeline.ts'

const AUDIO_LANE = 140

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('an added audio clip splits at the playhead into two clips', async ({
  device,
  screen,
}) => {
  const split = screen.getByTestId('tool-audio.split')
  await extractAudio(screen, device, 0.5)
  await scrubBy(screen, device, 2)
  await split.tap()
  await screen.getByTestId('tool-audio.delete').tap()
  await expect(split).toBeHidden()
  await selectAudioAt(screen, device, 1)
  await tapTimeline(screen, device, -1, AUDIO_LANE)
  await expect(split).toBeHidden()
})

test('audio running past the end of the video can be scrolled to', async ({
  device,
  screen,
}) => {
  const end = await audioPastTheVideoEnd(screen, device)
  const timecode = screen.getByTestId('timecode')
  await scrubBy(screen, device, 1)
  const [playhead = ''] = (await timecode.inputValue()).split(' / ')
  expect(playhead > end).toBe(true)
  await tapTimeline(screen, device, 0, AUDIO_LANE)
  await expect(screen.getByTestId('tool-audio.split')).toBeVisible()
})

test('splitting audio at the end of the video and deleting the rest ends it with the video', async ({
  device,
  screen,
}) => {
  const split = screen.getByTestId('tool-audio.split')
  const end = await audioPastTheVideoEnd(screen, device)
  await selectAudioAt(screen, device, 1)
  await split.tap()
  await device.back()
  await expect(split).toBeHidden()
  await selectAudioAt(screen, device, 1)
  await screen.getByTestId('tool-audio.delete').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(`${end} / ${end}`)
  await selectAudioAt(screen, device, -0.5)
  await tapTimeline(screen, device, 0.5, AUDIO_LANE)
  await expect(split).toBeHidden()
})

test('the project lasts as long as its audio, with black after the video, and exports whole', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await audioPastTheVideoEnd(screen, device)
  await scrubBy(screen, device, -1)
  await expect
    .poll(async () => centerBrightness(await preview.screenshot('video')))
    .toBeGreaterThan(BLACK)
  await scrubBy(screen, device, 2)
  await expect
    .poll(async () => centerBrightness(await preview.screenshot('past')))
    .toBeLessThan(BLACK)
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 90_000,
  })
  await expect.poll(() => latestExportMs(device)).toBeGreaterThan(7_900)
  expect(latestExportMs(device)).toBeLessThan(8_100)
})

test('a sped audio clip keeps its speed through a split and exports whole', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  await scrubBy(screen, device, 3)
  await scrubBy(screen, device, 3)
  await extractAudio(screen, device, 0.2)
  await openTool(screen, device, screen.getByTestId('tool-audio.speed'))
  await screen.getByText('0.5×').tap()
  await expect(timecode).toHaveValue(/ \/ 00:12$/)
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-audio.split').tap()
  await expect(timecode).toHaveValue(/ \/ 00:12$/)
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 90_000,
  })
  await expect.poll(() => latestExportMs(device)).toBeGreaterThan(11_900)
  expect(latestExportMs(device)).toBeLessThan(12_100)
})

const BLACK = 12

const extractAudio = async (screen: Screen, device: Device, at: number) => {
  await selectClipAt(screen, device, at)
  await openTool(screen, device, screen.getByTestId('tool-clip.extractAudio'))
  await expect(screen.getByTestId('tool-audio.split')).toBeVisible()
}

const audioPastTheVideoEnd = async (screen: Screen, device: Device) => {
  const timecode = screen.getByTestId('timecode')
  await scrubBy(screen, device, 3)
  await scrubBy(screen, device, 3)
  await extractAudio(screen, device, 0.2)
  await device.back()
  await selectClipAt(screen, device, 0.2)
  await screen.getByTestId('tool-clip.split').tap()
  await device.back()
  await expect(screen.getByTestId('tool-clip.split')).toBeHidden()
  await selectClipAt(screen, device, 0.5)
  await screen.getByTestId('tool-clip.delete').tap()
  await expect(timecode).toHaveValue(/^00:0[56] \/ 00:08$/)
  return (await timecode.inputValue()).split(' / ')[0]!
}

const selectAudioAt = async (
  screen: Screen,
  device: Device,
  seconds: number
) => {
  const split = screen.getByTestId('tool-audio.split')
  await expect(async () => {
    if (!(await split.isVisible()))
      await tapTimeline(screen, device, seconds, AUDIO_LANE)
    await expect(split).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 20_000 })
}
