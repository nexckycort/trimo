import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { playbackErrors } from './support/adb.ts'
import {
  freshApp,
  mediaOptimized,
  openTemplate,
  SEEDED,
} from './support/app.ts'

test('the year-end template turns a few picks into a full video', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await openTemplate(screen, 'template-year-end', [SEEDED.a, SEEDED.logo])

  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:31$/, {
    timeout: 30_000,
  })
  await mediaOptimized(screen)
  await screen.getByRole('button', 'Play').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[5-9] \//, {
    timeout: 30_000,
  })
  expect(playbackErrors(device)).toBe(0)

  await screen.getByText('Text', { exact: true }).tap()
  const rewinding = screen.getByText('rewinding 2026…', { exact: true })
  await expect(rewinding).toBeVisible()
  await screen.getByRole('button', 'Delete “rewinding 2026…”').tap()
  await expect(rewinding).toBeHidden()
})
