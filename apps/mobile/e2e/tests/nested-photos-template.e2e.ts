import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { playbackErrors } from './support/adb.ts'
import { freshApp, pickSeeded, pickSeededMany, SEEDED } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'

test('the nested photos template plays each photo inside the next one', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await screen.getByText('Templates', { exact: true }).first().tap()
  const card = screen.getByTestId('template-nested-photos')
  await screen.scrollUntilVisible(card)
  await card.tap()
  await pickSeededMany(screen, [SEEDED.a, SEEDED.logo])
  await screen.getByRole('button', 'Next').tap()

  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue(/ \/ 00:03$/, { timeout: 30_000 })
  const preview = screen.getByTestId('preview')
  const opening = await preview.screenshot('opening')
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue(/^00:0[1-3] \//, { timeout: 30_000 })
  await expect
    .poll(async () =>
      pixelDifference(opening, await preview.screenshot('nested'))
    )
    .toBeGreaterThan(0.04)
  expect(playbackErrors(device)).toBe(0)

  await screen.getByText('Audio', { exact: true }).tap()
  await expect(screen.getByText(/^Template music · /)).toBeVisible()
  await screen.getByRole('button', 'Remove').tap()
  await screen.getByRole('button', 'Choose music').tap()
  await screen.getByText('Extract from a video', { exact: true }).tap()
  await pickSeeded(screen, SEEDED.a)
  await expect(screen.getByText(/^Your song · /)).toBeVisible({
    timeout: 20_000,
  })
  await screen.getByRole('button', 'Use the template music').tap()
  await expect(screen.getByText(/^Template music · /)).toBeVisible()
})
