import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { freshApp } from './support/app.ts'
import {
  exportToGallery,
  exportedCornerColor,
  pullLatestExport,
} from './support/exports.ts'
import { COLORED_BACKGROUND } from './support/fixture.ts'
import { openFixtureProject } from './support/project.ts'

test('a colored background keeps its color in the exported video', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'colored-background')
  await exportToGallery(screen, 120_000)
  const color = exportedCornerColor(pullLatestExport(device))
  expect(color).toHaveLength(COLORED_BACKGROUND.length)
  expect(
    Math.max(
      ...COLORED_BACKGROUND.map((value, channel) =>
        Math.abs(value - color[channel]!)
      )
    )
  ).toBeLessThanOrEqual(TOLERANCE)
})

const TOLERANCE = 6
