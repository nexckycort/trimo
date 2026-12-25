import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { appData } from './support/adb.ts'
import {
  freshApp,
  mediaOptimized,
  pickSeededMany,
  SEEDED,
} from './support/app.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await screen.getByRole('button', 'New project').tap()
  await pickSeededMany(screen, [SEEDED.a, SEEDED.b])
  await expect(screen.getByText('Optimizing media…')).toBeVisible({
    timeout: 30_000,
  })
})

test('the editor waits for its media and then lets you edit', async ({
  device,
  screen,
}) => {
  await mediaOptimized(screen)
  expect(appData(device, 'ls files/proxies').match(/\.mp4/g)).toHaveLength(2)
  await screen.getByRole('button', 'Play').tap()
  await expect(screen.getByRole('button', 'Pause')).toBeVisible()
})

test('skipping lets you edit while the media is optimized', async ({
  device,
  screen,
}) => {
  await screen.getByRole('button', 'Skip').tap()
  await expect(screen.getByText('Optimizing media…')).toBeHidden()
  await screen.getByRole('button', 'Play').tap()
  await expect(screen.getByRole('button', 'Pause')).toBeVisible()
  await expect(() =>
    expect(
      appData(device, 'ls files/proxies').match(/^[^.]+\.mp4$/gm)
    ).toHaveLength(2)
  ).toPass({ timeout: 60_000 })
})
