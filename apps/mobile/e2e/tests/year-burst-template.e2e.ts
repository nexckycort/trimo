import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { playbackErrors } from './support/adb.ts'
import {
  box,
  freshApp,
  mediaOptimized,
  pickSeededMany,
  SEEDED,
} from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'

test('the burst template flies the pictures and then flashes them', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await screen.getByText('Templates', { exact: true }).first().tap()
  const card = screen.getByTestId('template-year-burst')
  await screen.scrollUntilVisible(card)
  await card.tap()
  await pickSeededMany(screen, [SEEDED.a, SEEDED.b])
  await screen.getByRole('button', 'Next').tap()

  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue(/ \/ 00:14$/, { timeout: 30_000 })
  await mediaOptimized(screen)
  const preview = screen.getByTestId('preview')
  const opening = await preview.screenshot('opening')
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue(/^00:(0[1-9]|1\d) \//, { timeout: 30_000 })
  await screen.getByRole('button', 'Pause').tap()

  const bar = await box(screen.getByTestId('template-scrub'))
  await screen.tapAt({
    x: Math.round(bar.x + bar.width * 0.75),
    y: Math.round(bar.y + bar.height / 2),
  })
  await expect(timecode).toHaveValue(/^00:(10|11) \//)
  await expect
    .poll(
      async () => pixelDifference(opening, await preview.screenshot('later')),
      { timeout: 40_000 }
    )
    .toBeGreaterThan(0.2)
  expect(playbackErrors(device)).toBe(0)
})
