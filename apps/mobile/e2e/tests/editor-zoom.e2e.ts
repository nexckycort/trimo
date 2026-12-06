import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { density } from './support/adb.ts'
import { createProject, freshApp } from './support/app.ts'
import { inkInBand } from './support/pixels.ts'
import { dragBy, pinchTimeline } from './support/timeline.ts'

const RULER_DP = 22

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('the timeline has a time ruler above the clips', async ({
  device,
  screen,
}) => {
  const shot = await screen.getByTestId('timeline').screenshot('ruler')
  expect(inkInBand(shot, RULER_DP * density(device))).toBeGreaterThan(0.003)
})

test('pinching out zooms in, so the same drag covers less time, and pinching in zooms back out', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  await pinchTimeline(screen, device, 60, 340)
  await dragBy(screen, device, 240)
  await expect(timecode).toHaveValue(/^00:0[01] /)
  await pinchTimeline(screen, device, 260, 30)
  await dragBy(screen, device, 240)
  await expect(timecode).toHaveValue(/^00:0[3-7] /, { timeout: 10_000 })
})
