import { test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb, clearLog, playbackErrors } from './support/adb.ts'
import { box } from './support/app.ts'
import { colorShare, pixelDifference } from './support/pixels.ts'
import { openSeededProject } from './support/seeded-project.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  clearLog(device)
})

test('full screen enlarges the preview, plays and pauses, and back returns to the editor', async ({
  device,
  screen,
}) => {
  const editing = await box(screen.getByTestId('preview'))
  await enterFullscreen(screen)
  await expect(screen.getByTestId('timeline')).toBeHidden()
  await expect(screen.getByRole('button', 'Undo')).toBeHidden()
  const shown = await box(screen.getByTestId('preview'))
  expect(shown.width * shown.height).toBeGreaterThan(
    editing.width * editing.height * 1.3
  )

  await screen.getByRole('button', 'Play').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(
    /^00:0[2-7] \/ 00:08$/,
    { timeout: 30_000 }
  )
  await screen.getByRole('button', 'Pause').tap()
  await expect(screen.getByRole('button', 'Play')).toBeVisible()
  const paused = await screen.getByTestId('timecode').inputValue()

  await device.back()
  await expect(screen.getByTestId('timeline')).toBeVisible()
  await expect(screen.getByTestId('fullscreen')).toBeHidden()
  await expect(screen.getByTestId('timecode')).toHaveValue(paused)
  expect(await box(screen.getByTestId('preview'))).toEqual(editing)
  expect(playbackErrors(device)).toBe(0)
})

test('the exit button and a swipe down both leave full screen', async ({
  device,
  screen,
}) => {
  await enterFullscreen(screen)
  await screen.getByRole('button', 'Exit full screen').tap()
  await expect(screen.getByTestId('timeline')).toBeVisible()

  await enterFullscreen(screen)
  const stage = await box(screen.getByTestId('fullscreen'))
  const x = Math.round(stage.x + stage.width / 2)
  adb(
    device,
    'shell',
    `input swipe ${x} ${Math.round(stage.y + stage.height * 0.25)} ${x} ${Math.round(stage.y + stage.height * 0.65)} 250`
  )
  await expect(screen.getByTestId('timeline')).toBeVisible()
  await expect(screen.getByTestId('fullscreen')).toBeHidden()
})

test('the timeline is drawn again after leaving full screen', async ({
  screen,
}) => {
  const timeline = screen.getByTestId('timeline')
  await expect
    .poll(async () => colorShare(await timeline.screenshot('loaded')))
    .toBeGreaterThan(0.02)
  const before = await timeline.screenshot('before')
  await enterFullscreen(screen)
  await screen.getByRole('button', 'Exit full screen').tap()
  await expect(timeline).toBeVisible()
  await expect
    .poll(async () =>
      pixelDifference(before, await timeline.screenshot('after'))
    )
    .toBeLessThan(0.01)
})

const enterFullscreen = async (screen: Screen) => {
  await screen.getByRole('button', 'Full screen').tap()
  await expect(screen.getByTestId('fullscreen')).toBeVisible()
}
