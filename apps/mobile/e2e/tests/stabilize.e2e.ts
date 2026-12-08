import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { createProject, freshApp } from './support/app.ts'
import { selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('stabilizing a clip analyzes it once and turning it off keeps the analysis', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await screen.getByTestId('tool-clip.stabilize').tap()
  await expect(
    screen.getByText('Crops the picture a little to steady it.')
  ).toBeVisible()

  await screen.getByLabel('Normal', { exact: true }).tap()
  await expect(screen.getByText('Stabilized')).toBeVisible({ timeout: 60_000 })

  await screen.getByLabel('Off', { exact: true }).tap()
  await expect(
    screen.getByText('Crops the picture a little to steady it.')
  ).toBeVisible()
  await screen.getByLabel('Strong', { exact: true }).tap()
  await expect(screen.getByText('Stabilized')).toBeVisible({ timeout: 10_000 })
})
