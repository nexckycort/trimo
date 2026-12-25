import { test } from '@e2e-dev/mobile'
import { expect, type Locator, type Screen } from 'e2e'
import { box, killAndRelaunch } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { openSeededProject } from './support/seeded-project.ts'
import { openTool, selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  await selectClipAt(screen, device, 0.5)
})

test('grading a color range previews live, toggles before and after, and applies once', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await openTool(screen, device, screen.getByTestId('tool-clip.hsl'))
  await expect(screen.getByRole('heading', 'HSL')).toBeVisible()
  const original = await settled(preview, 'original')

  await screen.getByRole('button', 'Red only').tap()
  await expect
    .poll(async () =>
      pixelDifference(original, await preview.screenshot('graded'))
    )
    .toBeGreaterThan(CHANGED)
  const graded = await settled(preview, 'graded-settled')

  await screen.getByRole('button', 'Show before').tap()
  await expect
    .poll(async () =>
      pixelDifference(original, await preview.screenshot('before'))
    )
    .toBeLessThan(SAME)
  await screen.getByRole('button', 'Show after').tap()
  await expect
    .poll(async () =>
      pixelDifference(graded, await preview.screenshot('after'))
    )
    .toBeLessThan(SAME)

  await tapApply(screen)
  await expect(screen.getByText('HSL applied')).toBeVisible()
})

test('an applied grade survives a restart, shows its recipe and Remove restores the picture', async ({
  app,
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await openTool(screen, device, screen.getByTestId('tool-clip.hsl'))
  const original = await settled(preview, 'original')
  await screen.getByRole('button', 'Red only').tap()
  await tapApply(screen)
  await expect(screen.getByText('HSL applied')).toBeVisible()
  await expect(screen.getByText('HSL applied')).toBeHidden()
  const graded = await settled(preview, 'graded')
  expect(pixelDifference(original, graded)).toBeGreaterThan(CHANGED)

  await killAndRelaunch(app, device)
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await expect(screen.getByRole('heading', 'HSL')).toBeVisible()
  await expect(screen.getByTestId('hsl-remove')).toBeVisible()
  await expect
    .poll(async () =>
      pixelDifference(graded, await preview.screenshot('reopened'))
    )
    .toBeLessThan(SAME)

  await screen.getByTestId('hsl-remove').tap()
  await expect
    .poll(async () =>
      pixelDifference(original, await preview.screenshot('removed'))
    )
    .toBeLessThan(SAME)
})

test('one undo after Apply restores the ungraded picture', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await openTool(screen, device, screen.getByTestId('tool-clip.hsl'))
  const original = await settled(preview, 'original')
  await screen.getByRole('button', 'Red only').tap()
  await tapApply(screen)
  await expect(screen.getByText('HSL applied')).toBeVisible()
  await expect
    .poll(async () =>
      pixelDifference(original, await preview.screenshot('applied'))
    )
    .toBeGreaterThan(CHANGED)

  await screen.getByRole('button', 'Undo').tap()
  await expect
    .poll(async () =>
      pixelDifference(original, await preview.screenshot('undone'))
    )
    .toBeLessThan(SAME)
})

test('the grade stays on the preview after an edit and after undoing it', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await openTool(screen, device, screen.getByTestId('tool-clip.adjust'))
  await screen.getByTestId('adjust-brightness').tap()
  const brightness = screen.getByRole('slider', BRIGHTNESS)
  const slider = await box(brightness)
  await screen.tapAt({
    x: Math.round(slider.x + slider.width * 0.85),
    y: Math.round(slider.y + slider.height / 2),
  })
  await expect(brightness).toHaveAccessibleName('Brightness, +1')
  await screen.getByRole('button', 'Done').tap()

  await openTool(screen, device, screen.getByTestId('tool-clip.hsl'))
  const original = await settled(preview, 'original')
  await screen.getByRole('button', 'Red only').tap()
  await expect
    .poll(async () =>
      pixelDifference(original, await preview.screenshot('graded'))
    )
    .toBeGreaterThan(CHANGED)

  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByRole('button', 'Redo')).toBeEnabled()
  await expect
    .poll(async () =>
      pixelDifference(original, await preview.screenshot('after-undo'))
    )
    .toBeGreaterThan(CHANGED)

  await screen.getByRole('button', 'Redo').tap()
  await expect
    .poll(async () =>
      pixelDifference(original, await preview.screenshot('after-redo'))
    )
    .toBeGreaterThan(CHANGED)
})

const tapApply = async (screen: Screen) => {
  const apply = screen.getByTestId('hsl-apply')
  await expect(apply).toBeEnabled({ timeout: 30_000 })
  await apply.tap()
}

const BRIGHTNESS = /^Brightness, /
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
