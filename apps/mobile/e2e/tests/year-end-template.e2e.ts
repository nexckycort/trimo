import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { playbackErrors } from './support/adb.ts'
import {
  freshApp,
  mediaOptimized,
  pickSeededMany,
  SEEDED,
} from './support/app.ts'

test('the year-end template turns a few picks into a full video', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await screen.getByText('Templates', { exact: true }).first().tap()
  await screen.getByTestId('template-year-end').tap()
  await pickSeededMany(screen, [SEEDED.a, SEEDED.logo])
  await screen.getByRole('button', 'Next').tap()

  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:28$/, {
    timeout: 30_000,
  })
  await mediaOptimized(screen)
  await screen.getByRole('button', 'Play').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[5-9] \//, {
    timeout: 30_000,
  })
  expect(playbackErrors(device)).toBe(0)

  await screen.getByText('Text', { exact: true }).tap()
  await expect(screen.getByText('rewinding 2026…')).toBeVisible()
})
