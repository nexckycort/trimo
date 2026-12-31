import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { density } from './support/adb.ts'
import { box } from './support/app.ts'
import { centerBrightness } from './support/pixels.ts'
import { openSeededProject } from './support/saved-project.ts'
import {
  AUDIO_LANE,
  cutOutMiddle,
  dragTimeline,
  dragWithoutFling,
  openTool,
  scrubBy,
  selectClipAt,
  tapTimeline,
  timelinePoint,
} from './support/timeline.ts'

const TRIM_HANDLE = 7 / 60
const TEXT_LANE = 202
const TEXT_SECONDS = 3
const PAST_THE_VIDEO = /^00:(09|[1-5]\d) \/ 00:(09|[1-5]\d)$/
const BLACK = 12

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
})

test('plays and pauses the video', async ({ screen }) => {
  await screen.getByRole('button', 'Play').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(
    /^00:0[3-7] \/ 00:08$/,
    { timeout: 30_000 }
  )
  await screen.getByRole('button', 'Pause').tap()
  await expect(screen.getByRole('button', 'Play')).toBeVisible()
  await expect(screen.getByTestId('timecode')).not.toHaveValue('00:00 / 00:08')
})

test('resumes in the second clip after scrubbing and pausing', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  await scrubBy(screen, device, 2.5)
  await scrubBy(screen, device, 2.4)
  await expect(timecode).toHaveValue(/^00:04 \/ 00:08$/)
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue(/^00:0[56] \/ 00:08$/)
  await screen.getByRole('button', 'Pause').tap()
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue('00:08 / 00:08', { timeout: 30_000 })
  await expect(screen.getByRole('button', 'Play')).toBeVisible()
})

test('plays the second clip after changing the speed of the first', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.speed'))
  await screen.getByText('2×').tap()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByRole('button', 'Play').tap()
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue(/^00:0[12] \/ 00:06$/)
  await screen.getByRole('button', 'Pause').tap()
  await scrubBy(screen, device, 2)
  await expect(timecode).toHaveValue(/^00:0[345] \/ 00:06$/)
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue('00:06 / 00:06', { timeout: 30_000 })
  await expect(screen.getByRole('button', 'Play')).toBeVisible()
})

test('splitting and deleting shortens the video, and undo and redo replay it', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  const total = await cutOutMiddle(screen, device)
  await screen.getByRole('button', 'Undo').tap()
  await expect(timecode).toHaveValue(/ \/ 00:08$/)
  await screen.getByRole('button', 'Redo').tap()
  await expect(timecode).toHaveValue(new RegExp(` / ${total}$`))
})

test('deleting the second part of a split lands on the cut, and undo and redo say what they changed', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  const toast = screen.getByTestId('toast')
  await selectClipAt(screen, device, 0.5)
  await scrubBy(screen, device, 2.5)
  await screen.getByTestId('tool-clip.split').tap()
  const cut = (await timecode.inputValue()).split(' / ')[0]!
  await tapTimeline(screen, device, -0.4)
  await expect(screen.getByTestId('tool-clip.split')).toBeHidden()
  await scrubBy(screen, device, 0.75)
  await expect(timecode).not.toHaveValue(new RegExp(`^${cut} `))
  await tapTimeline(screen, device, -0.35)
  await screen.getByTestId('tool-clip.delete').tap()
  await expect(timecode).toHaveValue(new RegExp(`^${cut} / 00:0[5-7]$`))
  await screen.getByRole('button', 'Undo').tap()
  await expect(toast).toHaveText('Undo: Delete')
  await screen.getByRole('button', 'Redo').tap()
  await expect(toast).toHaveText('Redo: Delete')
})

test('selecting a clip ahead of the playhead moves the playhead to its start', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  await selectClipAt(screen, device, 0.5)
  await scrubBy(screen, device, 2.5)
  await screen.getByTestId('tool-clip.split').tap()
  const cut = (await timecode.inputValue()).split(' / ')[0]!
  await scrubBy(screen, device, -1.5)
  await expect(timecode).not.toHaveValue(new RegExp(`^${cut} `))
  await tapTimeline(screen, device, 2)
  await expect(timecode).toHaveValue(new RegExp(`^${cut} `))
})

test('dragging the start handle trims the clip', async ({ device, screen }) => {
  const timecode = screen.getByTestId('timecode')
  await selectClipAt(screen, device, 0.5)
  await dragTimeline(screen, device, -TRIM_HANDLE, 1.5 - TRIM_HANDLE)
  await expect(timecode).toHaveValue(/\/ 00:0[67]$/)
  await screen.getByRole('button', 'Undo').tap()
  await expect(timecode).toHaveValue(/\/ 00:08$/)
})

test('holding a text handle at the screen edge scrolls and keeps lengthening it', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  const editText = screen.getByTestId('tool-text.edit')
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
  await scrubBy(screen, device, 2)
  await expect(timecode).toHaveValue(/^00:0[12] /)
  const frame = await box(screen.getByTestId('timeline'))
  const handle = await timelinePoint(
    screen,
    device,
    TEXT_SECONDS - 2 + TRIM_HANDLE,
    TEXT_LANE
  )
  dragWithoutFling(
    device,
    handle,
    { x: Math.round(frame.x + frame.width - 4 * density(device)), y: handle.y },
    3
  )
  await expect(timecode).toHaveValue(/^00:0[78] /)
  await expect(editText).toBeVisible()
  await tapTimeline(screen, device, 1.5, TEXT_LANE)
  await expect(editText).toBeHidden()
  await tapTimeline(screen, device, 1.5, TEXT_LANE)
  await expect(editText).toBeVisible()
  await screen.getByRole('button', 'Undo').tap()
  await tapTimeline(screen, device, 1.5, TEXT_LANE)
  await tapTimeline(screen, device, 1.5, TEXT_LANE)
  await expect(editText).toBeHidden()
})

test('an audio clip dragged past the end of the video stays there', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  const splitAudio = screen.getByTestId('tool-audio.split')
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.extractAudio'))
  await expect(splitAudio).toBeVisible()
  const frame = await box(screen.getByTestId('timeline'))
  const grab = await timelinePoint(screen, device, 2, AUDIO_LANE)
  const second = grab.x - (await timelinePoint(screen, device, 1)).x
  const drop = {
    x: Math.round(frame.x + frame.width - 4 * density(device)),
    y: grab.y,
  }
  dragWithoutFling(device, grab, drop, 3)
  await expect(timecode).toHaveValue(PAST_THE_VIDEO)
  await expect
    .poll(async () =>
      centerBrightness(await screen.getByTestId('preview').screenshot('past'))
    )
    .toBeLessThan(BLACK)
  await tapTimeline(screen, device, -2, AUDIO_LANE)
  await expect(splitAudio).toBeHidden()
  await screen.tapAt({ x: drop.x - second, y: drop.y })
  await expect(splitAudio).toBeVisible()
  await scrubBy(screen, device, 1)
  await expect(timecode).toHaveValue(PAST_THE_VIDEO)
})
