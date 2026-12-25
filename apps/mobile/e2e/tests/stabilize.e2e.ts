import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { clearLog, motionAnalyses } from './support/adb.ts'
import { mediaOptimized, pickSeeded, SEEDED } from './support/app.ts'
import { openSeededProject } from './support/seeded-project.ts'
import { openTool, selectClipAt } from './support/timeline.ts'

const HINT = 'Crops the picture a little to steady it.'
const ANALYZING = 'Analyzing motion…'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  clearLog(device)
})

test('stabilizing a clip analyzes it once and turning it off keeps the analysis', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.stabilize'))
  await expect(screen.getByText(HINT)).toBeVisible()
  expect(motionAnalyses(device)).toBe(0)

  await screen.getByText('Recommended', { exact: true }).tap()
  await expect(screen.getByText('Stabilized')).toBeVisible({ timeout: 60_000 })
  expect(motionAnalyses(device)).toBe(1)

  await screen.getByText('None', { exact: true }).tap()
  await expect(screen.getByText(HINT)).toBeVisible()
  await screen.getByText('Most stable', { exact: true }).tap()
  expect(await screen.getByText(ANALYZING).isVisible()).toBe(false)
  await expect(screen.getByText('Stabilized')).toBeVisible({ timeout: 10_000 })
  expect(await screen.getByText(ANALYZING).isVisible()).toBe(false)
  expect(motionAnalyses(device)).toBe(1)
})

test('a stabilized clip is not analyzed again on open, exports, and replacing it analyzes nothing', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.stabilize'))
  await screen.getByText('Recommended', { exact: true }).tap()
  await expect(screen.getByText('Stabilized')).toBeVisible({ timeout: 60_000 })

  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', /^\d+\/\d+\/\d+$/).tap()
  await expect(screen.getByText('Stabilized')).toBeVisible({ timeout: 30_000 })
  expect(motionAnalyses(device)).toBe(1)

  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 90_000,
  })
  await screen.getByRole('button', 'Done').last().tap()
  await expect(screen.getByTestId('timecode')).toBeVisible()

  await screen.getByRole('button', 'Done').tap()
  await expect(screen.getByText('Stabilized')).toBeHidden()
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.replace'))
  await pickSeeded(screen, SEEDED.b)
  await mediaOptimized(screen)
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.stabilize'))
  await expect(screen.getByText(HINT)).toBeVisible({ timeout: 15_000 })
  expect(motionAnalyses(device)).toBe(1)
})
