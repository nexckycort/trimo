import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { clearLog, playbackErrors } from './support/adb.ts'
import { pickSeeded, SEEDED, tapOnceSettled } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { openSeededProject } from './support/saved-project.ts'
import { addFadeAtCut, scrubBy } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
})

test('a text gets a template and new words', async ({ screen }) => {
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('textbox', 'Text').fill('Hola e2e')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
  await screen.getByTestId('tool-text.templates').tap()
  await tapOnceSettled(screen.getByRole('button', 'Impact'))
  await expect(screen.getByRole('button', 'Impact')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-text.edit').tap()
  await expect(screen.getByRole('textbox', 'Text')).toHaveValue('Hola e2e')
  await screen.getByRole('textbox', 'Text').fill('Adiós e2e')
  await screen.getByRole('button', 'Save').tap()
  await screen.getByTestId('tool-text.edit').tap()
  await expect(screen.getByRole('textbox', 'Text')).toHaveValue('Adiós e2e')
  await screen.getByRole('button', 'Cancel').tap()
})

test('a gallery image is added as an overlay', async ({ screen }) => {
  await screen.getByTestId('tool-overlay').tap()
  await pickSeeded(screen, SEEDED.logo)
  await expect(screen.getByLabel(/^Overlay\. Drag to move it/)).toBeVisible()
  await expect(screen.getByTestId('tool-overlay.opacity')).toBeVisible()
  await screen.getByRole('button', 'Delete overlay').tap()
  await expect(screen.getByLabel(/^Overlay\. Drag to move it/)).toBeHidden()
})

test('a filter segment is added and switched to black and white', async ({
  screen,
}) => {
  await screen.getByTestId('tool-filters').tap()
  await screen.getByTestId('tool-filters.add').tap()
  await expect(screen.getByRole('button', 'Vivid')).toBeSelected()
  await screen.getByTestId('filter-tab-classic').tap()
  await screen.getByRole('button', 'B&W').tap()
  await expect(screen.getByRole('button', 'B&W')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await expect(screen.getByTestId('tool-filter.delete')).toBeVisible()
})

test('a favorite filter is kept on the favorites tab', async ({ screen }) => {
  await screen.getByTestId('tool-filters').tap()
  await screen.getByTestId('tool-filters.add').tap()
  await screen.getByTestId('filter-tab-favorites').tap()
  await expect(
    screen.getByText('Tap a filter’s bookmark to save it here')
  ).toBeVisible()
  await screen.getByTestId('filter-tab-featured').tap()
  await screen.getByTestId('filter-tealOrange-favorite').tap()
  await screen.getByTestId('filter-tab-favorites').tap()
  await screen.getByRole('button', 'Teal & orange').tap()
  await expect(screen.getByRole('button', 'Teal & orange')).toBeSelected()
})

test('a transition is added on the cut between two clips and playback runs through it', async ({
  device,
  screen,
}) => {
  await addFadeAtCut(screen, device)
  await scrubBy(screen, device, -1)
  const preview = screen.getByTestId('preview')
  const before = await preview.screenshot('before-fade')
  clearLog(device)
  await screen.getByRole('button', 'Play').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue('00:02 / 00:07', {
    timeout: 30_000,
  })
  const duringFade = await preview.screenshot('during-fade')
  await expect(screen.getByTestId('timecode')).toHaveValue(
    /^00:0[3-7] \/ 00:07$/,
    { timeout: 30_000 }
  )
  await expect
    .poll(async () =>
      pixelDifference(before, await preview.screenshot('past-fade'))
    )
    .toBeGreaterThan(0.005)
  await expect(screen.getByTestId('timecode')).toHaveValue('00:07 / 00:07', {
    timeout: 15_000,
  })
  await expect(screen.getByRole('button', 'Play')).toBeVisible()
  expect(
    pixelDifference(duringFade, await preview.screenshot('last-clip'))
  ).toBeGreaterThan(0.005)
  expect(playbackErrors(device)).toBe(0)
})

test('a filter splits at the playhead and undo restores it', async ({
  screen,
  device,
}) => {
  await screen.getByTestId('tool-filters').tap()
  await screen.getByTestId('tool-filters.add').tap()
  await screen.getByRole('button', 'Done').tap()
  const split = screen.getByTestId('tool-filter.split')
  await expect(split).toBeDisabled()
  await scrubBy(screen, device, 1.5)
  await expect(split).toBeEnabled()
  await split.tap()
  await expect(split).toBeDisabled()
  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByTestId('tool-filters.add')).toBeVisible()
  await expect(screen.getByRole('button', 'Undo')).toBeEnabled()
  await expect(screen.getByRole('button', 'Redo')).toBeEnabled()
})
