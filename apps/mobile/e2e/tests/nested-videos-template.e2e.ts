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

test('the nested videos template plays each video inside the next one', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await screen.getByText('Templates', { exact: true }).first().tap()
  const card = screen.getByTestId('template-nested-videos')
  await screen.scrollUntilVisible(card)
  await card.tap()
  await pickSeededMany(screen, [SEEDED.a, SEEDED.b])
  await screen.getByRole('button', 'Next').tap()

  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue(/ \/ 00:0[45]$/, { timeout: 30_000 })
  await mediaOptimized(screen)
  const preview = screen.getByTestId('preview')
  const opening = await preview.screenshot('opening')
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue(/^00:0[1-5] \//, { timeout: 30_000 })
  await expect
    .poll(async () =>
      pixelDifference(opening, await preview.screenshot('nested'))
    )
    .toBeGreaterThan(0.04)
  expect(playbackErrors(device)).toBe(0)
})
