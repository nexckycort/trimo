import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { box, freshApp } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { openFixtureProject } from './support/project.ts'
import {
  dragWithoutFling,
  openTool,
  scrubBy,
  selectClipAt,
} from './support/timeline.ts'

test('switching clip effects while paused keeps video moving through later transitions', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'effects')
  await scrubBy(screen, device, 3.4)
  await scrubBy(screen, device, 3.4)
  await scrubBy(screen, device, 3.4)
  await scrubBy(screen, device, 3.4)
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue(/^00:1[123] \/ 00:21$/)
  await selectClipAt(screen, device, 0)
  await openTool(screen, device, screen.getByTestId('tool-clip.effects'))
  await screen.getByRole('button', 'Glitch').tap()
  await expect(screen.getByRole('button', 'Glitch')).toBeSelected()
  await screen.getByRole('button', 'VHS').tap()
  await expect(screen.getByRole('button', 'VHS')).toBeSelected()
  const vhs = await box(screen.getByRole('button', 'VHS'))
  dragWithoutFling(
    device,
    { x: vhs.x, y: vhs.y + vhs.height / 2 },
    { x: 80, y: vhs.y + vhs.height / 2 }
  )
  await screen.getByRole('button', 'Sparkle').tap()
  await expect(screen.getByRole('button', 'Sparkle')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue(/^00:1[89] \/ /, { timeout: 20_000 })
  const before = await screen.getByTestId('preview').screenshot('after-cut')
  await expect(timecode).toHaveValue(/^00:2[01] \/ /)
  expect(
    pixelDifference(
      before,
      await screen.getByTestId('preview').screenshot('moving')
    )
  ).toBeGreaterThan(0.005)
  await expect(screen.getByRole('button', 'Play')).toBeVisible({
    timeout: 10_000,
  })
})
