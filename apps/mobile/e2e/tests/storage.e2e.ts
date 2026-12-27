import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { appData } from './support/adb.ts'
import {
  createProject,
  freshApp,
  killAndRelaunch,
  SEEDED,
} from './support/app.ts'

test('the home screen evicts old proxies and deletes orphans, never a project file', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
  const list = (dir: string) => filesIn(device, dir)
  await expect(async () => expect(proxyVideos(device).length).toBe(2)).toPass({
    timeout: 60_000,
  })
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

test('deleting a video deletes its proxies only when no copy uses them', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await createProject(screen, [SEEDED.a])
  await expect(async () => expect(proxyVideos(device).length).toBe(1)).toPass({
    timeout: 60_000,
  })
  const proxies = proxyVideos(device)
  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', OPTIONS).tap()
  await screen.getByRole('menuitem', 'Duplicate').tap()
  await expect(screen.getByRole('button', COPY_OPTIONS)).toBeVisible()

  await deleteVideo(screen, OPTIONS)
  expect(proxyVideos(device)).toEqual(proxies)

  await deleteVideo(screen, COPY_OPTIONS)
  expect(proxyVideos(device)).toEqual([])
})

const OPTIONS = /^More options for [\d/]+$/

const COPY_OPTIONS = /^More options for [\d/]+ \(copy\)$/

const deleteVideo = async (screen: Screen, options: RegExp) => {
  await screen.getByRole('button', options).tap()
  await screen.getByRole('menuitem', 'Delete').tap()
  await screen.getByRole('button', 'Delete').tap()
  await expect(screen.getByRole('button', options)).toBeHidden()
}

const filesIn = (device: Device, dir: string) =>
  appData(device, `mkdir -p ${dir} && ls ${dir}`).split(/\s+/).filter(Boolean)

const proxyVideos = (device: Device) =>
  filesIn(device, 'files/proxies').filter((name) => /^[^.]+\.mp4$/.test(name))
