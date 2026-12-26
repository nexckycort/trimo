import { test } from '@e2e-dev/mobile'
import { expect, type Locator } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import { box, killAndRelaunch } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { openSeededProject } from './support/saved-project.ts'
import {
  dragWithoutFling,
  holdDrag,
  openTool,
  scrubBy,
  tapTimeline,
} from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  await scrubBy(screen, device, 1.5)
  await screen.getByTestId('tool-filters').tap()
  await screen.getByTestId('tool-filters.clip').tap()
  await expect(screen.getByRole('tab', 'Adjust')).toBeVisible()
})

test('raising the exposure brightens the preview and Apply to all copies it', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await screen.getByRole('tab', 'Adjust').tap()
  await screen.getByTestId('adjust-exposure').tap()
  const before = await settled(preview, 'before')
  const slider = await box(screen.getByRole('slider', /^Exposure/))
  const y = Math.round(slider.y + slider.height / 2)
  dragWithoutFling(
    device,
    { x: Math.round(slider.x + slider.width / 2), y },
    { x: Math.round(slider.x + slider.width - 4), y }
  )
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('exposed'))
    )
    .toBeGreaterThan(CHANGED)

  await screen.getByTestId('adjust-apply-all').tap()
  await expect(
    screen.getByText('Adjustments applied to every clip')
  ).toBeVisible()
})

test('a saved preset survives a restart and applies its look', async ({
  app,
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await screen.getByRole('tab', 'Presets').tap()
  await expect(screen.getByText(/^No presets yet/)).toBeVisible()
  await screen.getByRole('tab', 'Filters').tap()
  await screen.getByTestId('filter-tab-classic').tap()
  await screen.getByRole('button', 'B&W').tap()
  const graded = await settled(preview, 'graded')
  await screen.getByRole('tab', 'Presets').tap()
  await screen.getByTestId('preset-save').tap()
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByLabel('Preset 1', { exact: true })).toBeVisible()

  await screen.getByRole('tab', 'Filters').tap()
  await screen.getByTestId('filter-none').tap()
  await expect
    .poll(async () =>
      pixelDifference(graded, await preview.screenshot('ungraded'))
    )
    .toBeGreaterThan(CHANGED)

  await killAndRelaunch(app, device)
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await expect(screen.getByRole('heading', 'Filters')).toBeVisible()
  await screen.getByRole('tab', 'Presets').tap()
  await screen.getByLabel('Preset 1', { exact: true }).tap()
  await expect
    .poll(async () =>
      pixelDifference(graded, await preview.screenshot('preset-applied'))
    )
    .toBeLessThan(SAME)
})

test('a shared preset link adds the preset to Presets', async ({
  device,
  screen,
}) => {
  adb(
    device,
    'shell',
    `am start -a android.intent.action.VIEW -d 'trimo://filter?d=${SHARED_CODE}' ${PACKAGE}`
  )
  await expect(
    screen.getByText('Add “Shared look” to your presets?')
  ).toBeVisible()
  await screen.getByTestId('shared-preset-add').tap()
  await expect(
    screen.getByText('“Shared look” was added to presets')
  ).toBeVisible()
  await screen.getByTestId('shared-preset-done').tap()
  await screen.getByRole('tab', 'Presets').tap()
  await expect(screen.getByLabel('Shared look', { exact: true })).toBeVisible()
})

const SHARED_CODE =
  'eyJ2IjoxLCJuIjoiU2hhcmVkIGxvb2siLCJmIjoibW9ubyIsImkiOjEsImEiOnsiZXhwb3N1cmUiOjAuM319'

test('the Adjust tool copies the adjustments and pastes them back in one step', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await screen.getByRole('button', 'Done').tap()
  await openTool(screen, device, screen.getByTestId('tool-clip.adjust'))
  await expect(screen.getByRole('button', 'Reset')).toBeVisible()
  await expect(screen.getByTestId('adjust-paste')).toBeDisabled()
  await screen.getByTestId('adjust-exposure').tap()
  const before = await settled(preview, 'neutral')
  const slider = await box(screen.getByRole('slider', /^Exposure/))
  const y = Math.round(slider.y + slider.height / 2)
  dragWithoutFling(
    device,
    { x: Math.round(slider.x + slider.width / 2), y },
    { x: Math.round(slider.x + slider.width - 4), y }
  )
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('exposed'))
    )
    .toBeGreaterThan(CHANGED)

  await screen.getByTestId('adjust-copy').tap()
  await expect(screen.getByText('Adjustments copied')).toBeVisible()
  await screen.getByRole('button', 'Undo').tap()
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('undone'))
    )
    .toBeLessThan(CHANGED)

  await screen.getByTestId('adjust-paste').tap()
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('pasted'))
    )
    .toBeGreaterThan(CHANGED)
})

test('the preview follows the Brightness slider before it is released and one undo reverts the drag', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await screen.getByRole('button', 'Done').tap()
  await openTool(screen, device, screen.getByTestId('tool-clip.adjust'))
  await screen.getByTestId('adjust-brightness').tap()
  const before = await settled(preview, 'neutral')
  const slider = await box(screen.getByRole('slider', BRIGHTNESS))
  const y = Math.round(slider.y + slider.height / 2)
  const drag = holdDrag(
    device,
    { x: Math.round(slider.x + slider.width / 2), y },
    { x: Math.round(slider.x + slider.width - 4), y },
    HOLD_SECONDS
  )
  await expect
    .poll(
      async () => pixelDifference(before, await preview.screenshot('held')),
      { timeout: (HOLD_SECONDS - 2) * 1000 }
    )
    .toBeGreaterThan(CHANGED)
  expect(drag.isHeld()).toBe(true)
  await drag.released

  await screen.getByRole('button', 'Undo').tap()
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('undone'))
    )
    .toBeLessThan(CHANGED)
  await expect(screen.getByRole('button', 'Undo')).toBeDisabled()
})

test('a tap beside the thumb steps Brightness by one point and Apply to all copies it to the other clip', async ({
  device,
  screen,
}) => {
  const brightness = screen.getByRole('slider', BRIGHTNESS)
  const adjust = screen.getByTestId('tool-clip.adjust')
  await screen.getByRole('button', 'Done').tap()
  await tapTimeline(screen, device, SECOND_CLIP_S)
  await openTool(screen, device, adjust)
  await expect(brightness).toHaveAccessibleName('Brightness, 0')
  await screen.getByRole('button', 'Done').tap()

  await tapTimeline(screen, device, FIRST_CLIP_S)
  await openTool(screen, device, adjust)
  const slider = await box(brightness)
  await screen.tapAt({
    x: Math.round(slider.x + slider.width * 0.85),
    y: Math.round(slider.y + slider.height / 2),
  })
  await expect(brightness).toHaveAccessibleName('Brightness, +1')
  await screen.getByTestId('adjust-apply-all').tap()
  await expect(
    screen.getByText('Adjustments applied to every clip')
  ).toBeVisible()
  await screen.getByRole('button', 'Done').tap()

  await scrubBy(screen, device, 2.5)
  await tapTimeline(screen, device, SECOND_CLIP_S)
  await openTool(screen, device, adjust)
  await expect(brightness).toHaveAccessibleName('Brightness, +1')
})

const BRIGHTNESS = /^Brightness, /
const HOLD_SECONDS = 10
const FIRST_CLIP_S = -1
const SECOND_CLIP_S = 2.8

const CHANGED = 0.03
const SAME = 0.004

const settled = async (preview: Locator, name: string) => {
  await expect
    .poll(async () =>
      pixelDifference(
        await preview.screenshot(`${name}-first`),
        await preview.screenshot(`${name}-second`)
      )
    )
    .toBeLessThan(SAME)
  return preview.screenshot(name)
}
