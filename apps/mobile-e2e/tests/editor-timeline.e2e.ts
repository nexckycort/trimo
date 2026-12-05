import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { createProject, freshApp } from './support/app.ts'
import { cutOutMiddle, dragTimeline, selectClipAt } from './support/timeline.ts'

const TRIM_HANDLE = 7 / 60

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

test('dragging the start handle trims the clip', async ({ device, screen }) => {
  const timecode = screen.getByTestId('timecode')
  await selectClipAt(screen, device, 0.5)
  await dragTimeline(screen, device, -TRIM_HANDLE, 1.5 - TRIM_HANDLE)
  await expect(timecode).toHaveValue(/\/ 00:0[67]$/)
  await screen.getByRole('button', 'Undo').tap()
  await expect(timecode).toHaveValue(/\/ 00:08$/)
})
