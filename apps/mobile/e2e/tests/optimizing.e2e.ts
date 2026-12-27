import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, appData } from './support/adb.ts'
import {
  createProject,
  freshApp,
  pickSeededMany,
  SEEDED,
} from './support/app.ts'
import { shareIntoApp } from './support/share.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
})

test('small clips play while both proxies are built in the background', async ({
  device,
  screen,
}) => {
  await screen.getByRole('button', 'New project').tap()
  await pickSeededMany(screen, [SEEDED.a, SEEDED.b])
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  expect(await screen.getByRole('button', 'Skip').isVisible()).toBe(false)
  await screen.getByRole('button', 'Play').tap()
  await expect(screen.getByRole('button', 'Pause')).toBeVisible()
  await expect(screen.getByTestId('timecode')).toHaveValue(
    /^00:0[1-7] \/ 00:08$/
  )
  await screen.getByRole('button', 'Pause').tap()
  await expect(() =>
    expect(
      appData(device, 'ls files/proxies').match(/^[^.]+\.mp4$/gm)
    ).toHaveLength(2)
  ).toPass({ timeout: 60_000 })
})

test('a full HD export plays without waiting for its proxy', async ({
  device,
  screen,
}) => {
  await createProject(screen)
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 90_000,
  })
  await screen.getByRole('button', 'Done').tap()
  await screen.getByRole('button', 'Close').tap()
  const file = /_display_name=(Trimo-\d+\.mp4)/.exec(
    adb(
      device,
      'shell',
      `content query --uri content://media/external/video/media --projection _display_name --where "relative_path='Movies/Trimo/' AND width=1920 AND height=1080" --sort "_id DESC"`
    )
  )?.[1]
  if (!file) throw new Error('The 1080p export is missing')
  shareIntoApp(device, file)
  await screen.getByTestId('share').getByRole('button', 'New project').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  expect(await screen.getByRole('button', 'Skip').isVisible()).toBe(false)
  await screen.getByRole('button', 'Play').tap()
  await expect(screen.getByRole('button', 'Pause')).toBeVisible()
  await expect(screen.getByTestId('timecode')).toHaveValue(
    /^00:0[1-7] \/ 00:08$/
  )
  await screen.getByRole('button', 'Pause').tap()
  await expect(() =>
    expect(
      appData(device, 'ls files/proxies').match(/^[^.]+\.mp4$/gm)
    ).toHaveLength(3)
  ).toPass({ timeout: 60_000 })
})
