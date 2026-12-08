import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { freshApp } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'audio-tracks')
})

test('an older project keeps its overlapping audio on two tracks, and each track mutes on its own', async ({
  screen,
}) => {
  const first = screen.getByRole('button', 'Mute audio track 1')
  const second = screen.getByRole('button', 'Mute audio track 2')
  await expect(first).toBeVisible()
  await expect(second).toBeVisible()

  await second.tap()
  await expect(screen.getByRole('button', 'Unmute audio track 2')).toBeVisible()
  await expect(first).toBeVisible()

  await screen.getByRole('button', 'Undo').tap()
  await expect(second).toBeVisible()
})
