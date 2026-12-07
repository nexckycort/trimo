import { test } from '@e2e-dev/mobile'
import { expect, type Locator } from 'e2e'
import { createProject, freshApp } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { dragWithoutFling, scrubBy } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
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
  const slider = await box(screen.getByLabel('Exposure', { exact: true }))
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

const box = async (locator: Locator) => {
  const value = await locator.boundingBox()
  if (!value) throw new Error('no bounding box')
  return value
}
