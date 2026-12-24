import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { box, freshApp } from './support/app.ts'
import { pullLatestExport } from './support/exports.ts'
import { pixelDifference } from './support/pixels.ts'
import { openFixtureProject } from './support/project.ts'
import { scrubBy } from './support/timeline.ts'

test('every text animation looks the same in the preview and in the export', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'text-animations')
  const preview = screen.getByTestId('preview')
  const shots: string[] = []
  for (const seconds of STEPS) {
    await scrubBy(screen, device, seconds)
    await expect
      .poll(async () =>
        pixelDifference(
          await preview.screenshot('settling'),
          await preview.screenshot('settled')
        )
      )
      .toBe(0)
    shots.push(await preview.screenshot(`at-${shots.length}`))
  }
  const height = Math.round((await box(preview)).height)
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 120_000,
  })
  const video = pullLatestExport(device)
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    video,
    '-vf',
    `scale=-2:${height}`,
    join(dirname(video), 'frame-%03d.png'),
  ])
  const frames = readdirSync(dirname(video))
    .filter((name) => name.startsWith('frame-'))
    .map((name) => join(dirname(video), name))
  for (const shot of shots)
    expect(
      Math.min(...frames.map((frame) => pixelDifference(shot, frame)))
    ).toBeLessThan(SAME)
})

const STEPS = [1.3, -0.7, 1.7, 1.2]
const SAME = 0.01
