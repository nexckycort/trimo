import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { box, freshApp, pickSeededMany, SEEDED } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { holdDrag } from './support/timeline.ts'

test('dragging the picture chooses which part of a wide photo shows, and undo brings it back', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await screen.getByText('Templates', { exact: true }).first().tap()
  await screen.getByTestId('template-year-end').tap()
  await pickSeededMany(screen, [SEEDED.logo])
  await screen.getByRole('button', 'Next').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await screen.getByRole('button', 'Trim').tap()
  await screen.getByRole('button', /^Slot 5, /).tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:04 \//)

  const preview = screen.getByTestId('preview')
  await expect(preview).toBeVisible()
  const before = await preview.screenshot('centered')
  const area = await box(preview)
  const y = Math.round(area.y + area.height * 0.4)
  const drag = holdDrag(
    device,
    { x: Math.round(area.x + area.width * 0.2), y },
    { x: Math.round(area.x + area.width * 0.8), y },
    HOLD_SECONDS
  )
  await expect
    .poll(async () => pixelDifference(before, await preview.screenshot('held')))
    .toBeGreaterThan(MOVED)
  expect(drag.isHeld()).toBe(true)
  await drag.released
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('moved'))
    )
    .toBeGreaterThan(MOVED)

  await screen.getByRole('button', 'Undo').tap()
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('undone'))
    )
    .toBeLessThan(SAME)
})

const HOLD_SECONDS = 8
const MOVED = 0.04
const SAME = 0.01
