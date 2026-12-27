import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { box, freshApp, openTemplate, SEEDED } from './support/app.ts'

test('tapping a slot plays from it, and the bar moves the video to any moment', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await openTemplate(screen, 'template-year-end', [SEEDED.a, SEEDED.logo])
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toBeVisible({ timeout: 30_000 })

  await screen.getByRole('button', /^Slot 5, /).tap()
  await expect(timecode).toHaveValue(/^00:(0[5-9]|1\d) \//, { timeout: 10_000 })
  await screen.getByRole('button', 'Pause').tap()

  const bar = await box(screen.getByTestId('template-scrub'))
  await screen.tapAt({
    x: Math.round(bar.x + bar.width * 0.7),
    y: Math.round(bar.y + bar.height / 2),
  })
  await expect(timecode).toHaveValue(/^00:2[12] \//)
  await screen.getByRole('button', 'Play').tap()
  await expect(timecode).toHaveValue(/^00:(2[3-9]|3\d) \//, { timeout: 10_000 })
})
