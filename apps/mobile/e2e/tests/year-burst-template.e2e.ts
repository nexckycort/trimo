import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { playbackErrors } from './support/adb.ts'
import {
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
  await expect
    .poll(async () =>
      pixelDifference(opening, await preview.screenshot('flying'))
    )
    .toBeGreaterThan(0.04)
  await expect(timecode).toHaveValue(/^00:(0[7-9]|1[0-4]) \//, {
    timeout: 30_000,
  })
  await expect
    .poll(async () =>
      pixelDifference(opening, await preview.screenshot('flashing'))
    )
    .toBeGreaterThan(0.2)
  expect(playbackErrors(device)).toBe(0)
})
