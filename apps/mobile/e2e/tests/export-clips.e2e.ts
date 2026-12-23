import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { freshApp } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'

test('a project with many clips and transitions exports every time', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'many-cuts')
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 120_000,
  })
})
