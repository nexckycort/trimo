import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { createProject, freshApp } from './support/app.ts'
import { openTool, selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('stabilizing a clip analyzes it once and turning it off keeps the analysis', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.stabilize'))
  await expect(
    screen.getByText('Crops the picture a little to steady it.')
  ).toBeVisible()

  await screen.getByText('Recommended', { exact: true }).tap()
  await expect(screen.getByText('Stabilized')).toBeVisible({ timeout: 60_000 })

  await screen.getByText('None', { exact: true }).tap()
  await expect(
    screen.getByText('Crops the picture a little to steady it.')
  ).toBeVisible()
  await screen.getByText('Most stable', { exact: true }).tap()
  await expect(screen.getByText('Stabilized')).toBeVisible({ timeout: 10_000 })
})
