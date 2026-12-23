import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { density } from './support/adb.ts'
import { box, freshApp } from './support/app.ts'
import { shadedShare } from './support/pixels.ts'
import { openFixtureProject } from './support/project.ts'
import { openTool, selectClipAt, timelinePoint } from './support/timeline.ts'

const AUDIO_LANE = 140
const LANE_INSIDE_DP = 20
const PX_PER_SECOND = 60

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'rough-cut')
})

test('the audio lane draws the sound of its clip, flat where it is silent', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.extractAudio'))
  await expect(screen.getByTestId('tool-audio.split')).toBeVisible()

  const timeline = screen.getByTestId('timeline')
  const frame = await box(timeline)
  const dp = density(device)
  const playhead = await timelinePoint(screen, device, 0, AUDIO_LANE)
  const lane = (file: string, fromSeconds: number, toSeconds: number) =>
    shadedShare(file, {
      x: Math.round(playhead.x - frame.x + fromSeconds * PX_PER_SECOND * dp),
      y: Math.round(playhead.y - frame.y - (LANE_INSIDE_DP / 2) * dp),
      width: Math.round((toSeconds - fromSeconds) * PX_PER_SECOND * dp),
      height: Math.round(LANE_INSIDE_DP * dp),
    })

  await expect
    .poll(async () => lane(await timeline.screenshot('sound'), 0.2, 0.8), {
      timeout: 30_000,
    })
    .toBeGreaterThan(0.2)
  expect(lane(await timeline.screenshot('silence'), 1.3, 2.7)).toBeLessThan(0.1)
})
