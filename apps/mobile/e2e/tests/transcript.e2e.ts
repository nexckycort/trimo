import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { freshApp } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'
import { openTool, selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'rough-cut')
})

test('the transcript panel opens for a video clip', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.transcript'))
  await expect(screen.getByRole('heading', 'Transcript')).toBeVisible()
  await expect(screen.getByLabel('Language')).toBeVisible()
  await expect(screen.getByText(/^Tap words; touch and hold/)).toBeVisible()
  await expect(
    screen.getByText('Speech is processed on this device.')
  ).toBeVisible()
})

test('the transcript panel refuses a clip at another speed', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.speed'))
  await screen.getByText('2×').tap()
  await screen.getByRole('button', 'Done').tap()

  await openTool(screen, device, screen.getByTestId('tool-clip.transcript'))
  await expect(
    screen.getByText(/^Choose an unmuted video clip at normal speed/)
  ).toBeVisible()
})
