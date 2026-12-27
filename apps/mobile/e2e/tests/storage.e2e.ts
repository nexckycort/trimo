import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { appData } from './support/adb.ts'
import { createProject, freshApp, killAndRelaunch } from './support/app.ts'

test('the home screen evicts old proxies and deletes orphans, never a project file', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
  const list = (dir: string) =>
    appData(device, `mkdir -p ${dir} && ls ${dir}`).split(/\s+/).filter(Boolean)
  await expect(async () =>
    expect(
      list('files/proxies').filter((name) => /^[^.]+\.mp4$/.test(name)).length
    ).toBe(2)
  ).toPass({ timeout: 60_000 })
  const proxies = list('files/proxies')
  expect(list('files/media')).toEqual([])

  appData(
    device,
    'truncate -s 1200M files/proxies/stale.mp4 && echo x > files/media/orphan.mp4 && chmod 666 files/proxies/stale.mp4 files/media/orphan.mp4'
  )
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByTestId('home-hero')).toBeVisible()
  await expect(async () =>
    expect(list('files/proxies')).toEqual(proxies)
  ).toPass({ timeout: 30_000 })

  await killAndRelaunch(app, device)
  await expect(async () =>
    expect(appData(device, 'cat cache/orphan-files.txt')).toContain(
      'media/orphan.mp4'
    )
  ).toPass({ timeout: 60_000 })
  expect(list('files/media')).toEqual(['orphan.mp4'])

  await killAndRelaunch(app, device)
  await expect(async () => expect(list('files/media')).toEqual([])).toPass({
    timeout: 60_000,
  })
  expect(list('files/proxies')).toEqual(proxies)
})
