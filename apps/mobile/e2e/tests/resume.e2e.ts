import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb } from './support/adb.ts'
import { killAndRelaunch } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { openSeededProject } from './support/saved-project.ts'
import {
  cutOutMiddle,
  scrubBy,
  selectClipAt,
  timelinePoint,
} from './support/timeline.ts'

const TRIM_HANDLE = 7 / 60

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
})

test('a saved preview survives a process restart and still seeks', async ({
  app,
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await scrubBy(screen, device, 1.5)
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue('00:01 / 00:08')
  const reference = await preview.screenshot('reference')
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByRole('heading', 'My videos')).toBeVisible()
  await killAndRelaunch(app, device)
  await screen.getByRole('button', /^\d+\/\d+\/\d+$/).tap({ timeout: 30_000 })
  await expect(timecode).toHaveValue('00:01 / 00:08')
  await expect
    .poll(async () =>
      pixelDifference(reference, await preview.screenshot('restored'))
    )
    .toBeLessThan(0.02)
  await scrubBy(screen, device, 2)
  await expect
    .poll(async () =>
      pixelDifference(reference, await preview.screenshot('moved'))
    )
    .toBeGreaterThan(0.02)
})

test('reopening a project puts you back where you left it', async ({
  app,
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  const total = await cutOutMiddle(screen, device)
  await scrubBy(screen, device, 1)
  const left = await timecode.inputValue()
  await selectClipAt(screen, device, -0.5)
  await screen.getByTestId('tool-clip.speed').tap()
  await expect(screen.getByRole('heading', 'Speed')).toBeVisible()

  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', /^\d+\/\d+\/\d+$/).tap()

  await expect(timecode).toHaveValue(left, { timeout: 30_000 })
  await expect(screen.getByRole('heading', 'Speed')).toBeVisible()
  await screen.getByRole('button', 'Done').tap()
  await expect(screen.getByTestId('tool-clip.split')).toBeVisible()
  await screen.getByRole('button', 'Undo').tap()
  await screen.getByRole('button', 'Undo').tap()
  await expect(timecode).toHaveValue(/ \/ 00:08$/)
  await screen.getByRole('button', 'Redo').tap()
  await screen.getByRole('button', 'Redo').tap()
  await expect(timecode).toHaveValue(new RegExp(` / ${total}$`))

  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByTestId('home-hero')).toBeVisible()
  await killAndRelaunch(app, device)
  await expect(screen.getByTestId('home-hero')).toBeVisible({
    timeout: 30_000,
  })
})

test('an app killed in the editor comes back into the project, where it was', async ({
  app,
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  await cutOutMiddle(screen, device)
  await scrubBy(screen, device, 1)
  const left = await timecode.inputValue()
  await selectClipAt(screen, device, -0.5)

  adb(device, 'shell', 'input keyevent KEYCODE_HOME && sleep 1')
  await killAndRelaunch(app, device)

  await expect(timecode).toHaveValue(left, { timeout: 30_000 })
  await expect(screen.getByTestId('tool-clip.split')).toBeVisible()
  await screen.getByRole('button', 'Undo').tap()
  await screen.getByRole('button', 'Undo').tap()
  await expect(timecode).toHaveValue(/ \/ 00:08$/)
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByTestId('home-hero')).toBeVisible()
})

test('an edit is kept when the app is killed right after it', async ({
  app,
  device,
  screen,
}) => {
  const total = await cutOutMiddle(screen, device)
  await killAndRelaunch(app, device)
  await expect(screen.getByTestId('timecode')).toHaveValue(
    new RegExp(` / ${total}$`),
    { timeout: 30_000 }
  )
})

test('a trim in progress is kept when the app goes to the background', async ({
  app,
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  const from = await timelinePoint(screen, device, -TRIM_HANDLE)
  const to = await timelinePoint(screen, device, 1.5 - TRIM_HANDLE)
  adb(
    device,
    'shell',
    [
      `input motionevent DOWN ${from.x} ${from.y}`,
      `input motionevent MOVE ${Math.round((from.x + to.x) / 2)} ${to.y}`,
      `input motionevent MOVE ${to.x} ${to.y}`,
      'sleep 0.4',
      'input keyevent KEYCODE_HOME',
      'sleep 1',
    ].join(' && ')
  )
  await killAndRelaunch(app, device)
  await expect(screen.getByTestId('timecode')).toHaveValue(/\/ 00:0[67]$/, {
    timeout: 30_000,
  })
})
