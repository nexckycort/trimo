import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { density } from './support/adb.ts'
import { createProject, freshApp } from './support/app.ts'
import {
  cutOutMiddle,
  dragTimeline,
  dragWithoutFling,
  scrubBy,
  selectClipAt,
  tapTimeline,
  timelinePoint,
} from './support/timeline.ts'

const TRIM_HANDLE = 7 / 60
const TEXT_LANE = 202
const TEXT_SECONDS = 3
const AUDIO_LANE = 140
const PAST_THE_VIDEO = /^00:(09|[1-5]\d) \/ 00:08$/

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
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
  await screen.getByRole('button', 'Done').tap()
  await scrubBy(screen, device, 2)
  await expect(timecode).toHaveValue(/^00:0[12] /)
  const box = await screen.getByTestId('timeline').boundingBox()
  if (!box) throw new Error('The timeline is not on screen')
  const handle = await timelinePoint(
    screen,
    device,
    TEXT_SECONDS - 2 + TRIM_HANDLE,
    TEXT_LANE
  )
  dragWithoutFling(
    device,
    handle,
    { x: Math.round(box.x + box.width - 4 * density(device)), y: handle.y },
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
  const extract = screen.getByTestId('tool-clip.extractAudio')
  await selectClipAt(screen, device, 0.5)
  const speed = await screen.getByTestId('tool-clip.speed').boundingBox()
  if (!speed) throw new Error('The clip tools are not on screen')
  await expect(async () => {
    if (!(await extract.isVisible()))
      dragWithoutFling(
        device,
        { x: Math.round(speed.x + speed.width / 2), y: speed.y + 10 },
        { x: Math.round(speed.x - speed.width * 2), y: speed.y + 10 },
        0
      )
    await expect(extract).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
  await extract.tap()
  await expect(splitAudio).toBeVisible()
  const box = await screen.getByTestId('timeline').boundingBox()
  if (!box) throw new Error('The timeline is not on screen')
  const grab = await timelinePoint(screen, device, 2, AUDIO_LANE)
  dragWithoutFling(
    device,
    grab,
    { x: Math.round(box.x + box.width - 4 * density(device)), y: grab.y },
    3
  )
  await expect(timecode).toHaveValue(PAST_THE_VIDEO)
  await tapTimeline(screen, device, 3, AUDIO_LANE)
  await expect(splitAudio).toBeHidden()
  await tapTimeline(screen, device, 3, AUDIO_LANE)
  await expect(splitAudio).toBeVisible()
  await scrubBy(screen, device, 1)
  await expect(timecode).toHaveValue(PAST_THE_VIDEO)
})
