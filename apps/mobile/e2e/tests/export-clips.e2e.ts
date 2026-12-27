import { test } from '@e2e-dev/mobile'
import { freshApp } from './support/app.ts'
import { exportToGallery } from './support/exports.ts'
import { openFixtureProject } from './support/project.ts'

test('a project with many clips and transitions exports every time', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'many-cuts')
  await exportToGallery(screen, 120_000)
})
