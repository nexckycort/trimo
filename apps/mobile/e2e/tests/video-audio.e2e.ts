import { test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { setReadingTime } from './support/adb.ts'
import { pickSeeded, SEEDED } from './support/app.ts'
import { openSeededProject } from './support/saved-project.ts'
import {
  AUDIO_LANE,
  selectAudioAt,
  scrubBy,
  tapTimeline,
} from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
})

test.afterEach(({ device }) => {
  setReadingTime(device, 0)
})

test('the sound of another video is added as an audio clip at the playhead', async ({
  device,
  screen,
}) => {
  const split = screen.getByTestId('tool-audio.split')
  const timecode = screen.getByTestId('timecode')
  await scrubBy(screen, device, 2)
  await addSoundOf(screen, SEEDED.b)
  await expect(split).toBeVisible({ timeout: 30_000 })
  await expect(timecode).toHaveValue(/ \/ 00:08$/)
  await device.back()
  await expect(split).toBeHidden()
  await tapTimeline(screen, device, -1, AUDIO_LANE)
  await expect(split).toBeHidden()
  await selectAudioAt(screen, device, 1)
  await screen.getByTestId('tool-audio.delete').tap()
  await expect(split).toBeHidden()
  await tapTimeline(screen, device, 1, AUDIO_LANE)
  await expect(split).toBeHidden()
})

test('a sound added where playback ended follows the last one on its track', async ({
  device,
  screen,
}) => {
  const split = screen.getByTestId('tool-audio.split')
  const timecode = screen.getByTestId('timecode')
  await scrubBy(screen, device, 4)
  await addSoundOf(screen, SEEDED.b)
  await expect(split).toBeVisible({ timeout: 30_000 })
  await device.back()
  await expect(split).toBeHidden()
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue('00:08 / 00:08', { timeout: 20_000 })
  await addSoundOf(screen, SEEDED.a)
  await expect(timecode).toHaveValue(/ \/ 00:12$/, { timeout: 30_000 })
  await device.back()
  await expect(split).toBeHidden()
  await selectAudioAt(screen, device, 1)
})

test('a video without sound adds nothing and says so', async ({
  device,
  screen,
}) => {
  setReadingTime(device, 15_000)
  await addSoundOf(screen, SEEDED.silent)
  await expect(screen.getByTestId('toast')).toHaveText(
    'This video has no sound.',
    { timeout: 30_000 }
  )
  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:08$/)
  await expect(screen.getByTestId('tool-audio.split')).toBeHidden()
})

const addSoundOf = async (screen: Screen, item: RegExp) => {
  const fromVideo = screen.getByTestId('tool-audio.fromVideo')
  if (!(await fromVideo.isVisible()))
    await screen.getByTestId('tool-audio').tap()
  await fromVideo.tap()
  await pickSeeded(screen, item)
}
