import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { box, freshApp, pickSeededMany, SEEDED } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { holdDrag } from './support/timeline.ts'

test('the frame screen moves and zooms a photo, and undo brings it back', async ({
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
  await screen.getByRole('button', /^Slot 5, /).tap()
  await screen.getByRole('button', 'Frame').tap()

  const stage = screen.getByTestId('frame-stage')
  await expect(stage).toBeVisible()
  await expect
    .poll(async () => {
      const first = await stage.screenshot('loading')
      return pixelDifference(first, await stage.screenshot('loaded'))
    })
    .toBeLessThan(SAME)
  const before = await stage.screenshot('centered')
  const area = await box(stage)
  const y = Math.round(area.y + area.height * 0.4)
  const drag = holdDrag(
    device,
    { x: Math.round(area.x + area.width * 0.2), y },
    { x: Math.round(area.x + area.width * 0.8), y },
    HOLD_SECONDS
  )
  await expect
    .poll(async () => pixelDifference(before, await stage.screenshot('held')))
    .toBeGreaterThan(MOVED)
  expect(drag.isHeld()).toBe(true)
  await drag.released
  await screen.getByRole('button', 'Reset').tap()
  await expect
    .poll(async () => pixelDifference(before, await stage.screenshot('reset')))
    .toBeLessThan(SAME)

  await screen.getByRole('button', 'Zoom in').tap()
  await screen.getByRole('button', 'Done').tap()
  await expect(stage).toBeHidden()
  const undo = screen.getByRole('button', 'Undo')
  await expect(undo).toBeEnabled()
  await undo.tap()
  await expect(undo).toBeDisabled()
})

const HOLD_SECONDS = 6
const MOVED = 0.04
const SAME = 0.01
