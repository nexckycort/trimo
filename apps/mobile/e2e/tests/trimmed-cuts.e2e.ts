import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { freshApp } from './support/app.ts'
import { colorShare, pixelDifference } from './support/pixels.ts'
import { openFixtureProject } from './support/project.ts'
import { scrubBy, selectClipAt } from './support/timeline.ts'

const PICTURE_SHOWN = 0.3
const ANOTHER_CLIP = 0.3

test('the picture moves on to the next trimmed clip while a longer audio clip plays', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'trimmed-cuts')
  const timecode = screen.getByTestId('timecode')
  const preview = screen.getByTestId('preview')
  await expect(timecode).toHaveValue('00:00 / 00:12')
  await expect
    .poll(async () => colorShare(await preview.screenshot('loading')), {
      timeout: 30_000,
    })
    .toBeGreaterThan(PICTURE_SHOWN)
  const first = await preview.screenshot('first-clip')

  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue(/^00:0[4-8] \/ /, { timeout: 30_000 })
  expect(
    pixelDifference(first, await preview.screenshot('next-clip'))
  ).toBeGreaterThan(ANOTHER_CLIP)
})

test('playback runs through the transitions between short clips until the end', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'short-transitions')
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue('00:00 / 00:12')
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue('00:12 / 00:12', { timeout: 60_000 })
})

for (const fixture of ['short-music', 'short-music-transitions'] as const) {
  test(`playback runs to the end after an edit past the end of the music in ${fixture}`, async ({
    app,
    device,
    screen,
  }) => {
    await freshApp({ app, device, screen })
    await openFixtureProject(device, screen, fixture)
    const timecode = screen.getByTestId('timecode')
    await scrubBy(screen, device, 2)
    await scrubBy(screen, device, 2)
    const before = await timecode.inputValue()
    expect(before).toMatch(/^00:0[34] /)
    await selectClipAt(screen, device, 0.2)
    await screen.getByTestId('tool-clip.split').tap()
    await selectClipAt(screen, device, 0.2)
    await screen.getByTestId('tool-clip.delete').tap()
    await expect(timecode).not.toHaveValue(before)
    await screen.getByRole('button', 'Play').tap()
    await expect(timecode).toHaveValue(/^(\S+) \/ \1$/, { timeout: 30_000 })
  })
}
