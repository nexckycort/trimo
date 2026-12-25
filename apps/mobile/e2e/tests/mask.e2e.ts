import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { box } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { openSeededProject } from './support/seeded-project.ts'
import {
  dragWithoutFling,
  holdDrag,
  openTool,
  scrubBy,
  selectClipAt,
} from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  await selectClipAt(screen, device, 0.5)
  await scrubBy(screen, device, 1)
})

test('a mask on a clip shows the background and follows the finger over the preview', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  const undo = screen.getByRole('button', 'Undo')
  await device.back()
  await openTool(screen, device, screen.getByTestId('tool-background'))
  await screen.getByRole('button', 'White').tap()
  await screen.getByRole('button', 'Done').tap()
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.mask'))
  await expect(screen.getByTestId('mask-area')).toBeHidden()

  const whole = await preview.screenshot('whole')
  await screen.getByLabel('Circle', { exact: true }).tap()
  await expect(screen.getByTestId('mask-area')).toBeVisible()
  await expect
    .poll(async () =>
      pixelDifference(whole, await preview.screenshot('masked'))
    )
    .toBeGreaterThan(MASKED)

  const masked = await preview.screenshot('before-drag')
  const area = await box(preview)
  const center = {
    x: Math.round(area.x + area.width / 2),
    y: Math.round(area.y + area.height / 2),
  }
  const drag = holdDrag(
    device,
    center,
    { x: Math.round(center.x + area.width / 4), y: center.y },
    HOLD_SECONDS
  )
  await expect
    .poll(
      async () => pixelDifference(masked, await preview.screenshot('held')),
      { timeout: (HOLD_SECONDS - 2) * 1000 }
    )
    .toBeGreaterThan(MOVED)
  expect(drag.isHeld()).toBe(true)
  await drag.released

  const positionX = screen.getByRole('slider', /^Position X/)
  await screen.scrollUntilVisible(positionX)
  await expect(positionX).toHaveAccessibleName(/^Position X, \+[1-9]\d?$/)
  await undo.tap()
  await expect(positionX).toHaveAccessibleName('Position X, 0')
  await undo.tap()
  await expect(screen.getByTestId('mask-area')).toBeHidden()
})

test('Apply to all gives the other clip the same mask', async ({
  device,
  screen,
}) => {
  const mask = screen.getByTestId('tool-clip.mask')
  await screen.getByTestId('tool-clip.split').tap()
  await device.back()
  await expect(screen.getByTestId('tool-media')).toBeVisible()
  await selectClipAt(screen, device, -0.5)
  await openTool(screen, device, mask)
  await screen.getByLabel('Line', { exact: true }).tap()
  await screen.getByTestId('mask-apply-all').tap()
  await expect(screen.getByText('Mask applied to every clip')).toBeVisible()
  await screen.getByRole('button', 'Done').tap()

  await device.back()
  await expect(screen.getByTestId('tool-media')).toBeVisible()
  await selectClipAt(screen, device, 2.75)
  await openTool(screen, device, mask)
  await expect(screen.getByTestId('mask-area')).toBeVisible()
  await expect(screen.getByRole('slider', /^Feather/)).toHaveAccessibleName(
    'Feather, 50%'
  )
})

test('a line mask softens with its slider and resets its place', async ({
  device,
  screen,
}) => {
  await openTool(screen, device, screen.getByTestId('tool-clip.mask'))
  await screen.getByLabel('Line', { exact: true }).tap()
  const feather = screen.getByRole('slider', /^Feather/)
  await expect(feather).toHaveAccessibleName('Feather, 50%')
  const track = await box(feather)
  const y = Math.round(track.y + track.height / 2)
  dragWithoutFling(
    device,
    { x: Math.round(track.x + track.width / 2), y },
    { x: Math.round(track.x + track.width - 2), y }
  )
  await expect(feather).toHaveAccessibleName('Feather, 100%')

  const reset = screen.getByRole('button', 'Reset')
  await expect(reset).toBeDisabled()
  const area = await box(screen.getByTestId('preview'))
  const x = Math.round(area.x + area.width / 2)
  dragWithoutFling(
    device,
    { x, y: Math.round(area.y + area.height / 2) },
    { x, y: Math.round(area.y + area.height * 0.7) }
  )
  await expect(reset).toBeEnabled()
  await reset.tap()
  await expect(reset).toBeDisabled()
  await expect(feather).toHaveAccessibleName('Feather, 100%')
})

test('any color can fill the background', async ({ device, screen }) => {
  await device.back()
  await openTool(screen, device, screen.getByTestId('tool-background'))
  const custom = screen.getByTestId('background-custom')
  await custom.tap()
  await screen.getByRole('textbox', 'Hex').fill('12AB9F')
  await screen.getByRole('button', 'Apply').tap()
  await expect(custom).toBeSelected()
  await expect(screen.getByRole('radio', 'Recent color #12AB9F')).toBeChecked()

  await custom.tap()
  await expect(screen.getByRole('textbox', 'Hex')).toHaveValue('#12AB9F')
  await screen.getByRole('button', 'Cancel').tap()
  await screen.getByRole('button', 'White').tap()
  await expect(custom).not.toBeSelected()
  await screen.getByRole('button', 'Undo').tap()
  await expect(custom).toBeSelected()
})

const MASKED = 0.05
const MOVED = 0.03
const HOLD_SECONDS = 10
