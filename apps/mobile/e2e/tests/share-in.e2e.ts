import { test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import {
  createProject,
  freshApp,
  mediaOptimized,
  SEEDED,
} from './support/app.ts'
import { shareIntoApp } from './support/share.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
})

test('a video shared with Trimo starts a new project', async ({
  device,
  screen,
}) => {
  shareIntoApp(device, 'trimo-e2e-a.mp4')
  await expect(screen.getByRole('heading', 'Add to…')).toBeVisible()
  await expect(screen.getByText('1 file')).toBeVisible()
  await expect(screen.getByText('Your projects')).toBeHidden()
  await choose(screen, 'New project')
  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:04$/, {
    timeout: 30_000,
  })
})

test('a video shared with Trimo goes to the end of the project you pick', async ({
  device,
  screen,
}) => {
  await createProject(screen, [SEEDED.a])
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByTestId('home-hero')).toBeVisible()

  shareIntoApp(device, 'trimo-e2e-b.mp4')
  await choose(screen, DATED)
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue(/^00:04 \/ 00:08$/, { timeout: 30_000 })
  await mediaOptimized(screen)

  await screen.getByRole('button', 'Undo').tap()
  await expect(timecode).toHaveValue(/ \/ 00:04$/)
  await screen.getByRole('button', 'Redo').tap()
  await expect(timecode).toHaveValue(/ \/ 00:08$/)

  await screen.getByRole('button', 'Close').tap()
  await screen.getByTestId('home-hero').tap()
  await expect(timecode).toHaveValue(/ \/ 00:08$/, { timeout: 30_000 })
})

test('sharing while a project is open can add to that same project', async ({
  device,
  screen,
}) => {
  await createProject(screen, [SEEDED.a])
  shareIntoApp(device, 'trimo-e2e-logo.png')
  await choose(screen, DATED)
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:04 \/ 00:07$/, {
    timeout: 30_000,
  })
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByTestId('home-hero')).toBeVisible()
})

test('cancelling a share leaves the projects as they were', async ({
  device,
  screen,
}) => {
  shareIntoApp(device, 'trimo-e2e-a.mp4')
  await choose(screen, 'Cancel')
  await expect(
    screen.getByRole('heading', 'Create your first video')
  ).toBeVisible()
})

test('an app closed by Android after a share comes back to the project', async ({
  device,
  screen,
}) => {
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  shareIntoApp(device, 'trimo-e2e-a.mp4')
  await choose(screen, 'New project')
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })

  adb(device, 'shell', 'input keyevent KEYCODE_HOME && sleep 2')
  await expect(() => {
    adb(device, 'shell', 'am', 'kill', PACKAGE)
    expect(adb(device, 'shell', `pidof ${PACKAGE} || true`).trim()).toBe('')
  }).toPass({ timeout: 30_000 })
  adb(
    device,
    'shell',
    `am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${PACKAGE}/.MainActivity`
  )
  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:04$/, {
    timeout: 30_000,
  })
})

const DATED = /^\d+\/\d+\/\d+$/

const choose = async (screen: Screen, option: string | RegExp) => {
  const share = screen.getByTestId('share')
  await expect(share).toBeVisible({ timeout: 30_000 })
  await expect(async () => {
    if (await share.isVisible())
      await screen.getByRole('button', option).tap({ timeout: 2_000 })
    await expect(share).toBeHidden({ timeout: 5_000 })
  }).toPass({ timeout: 30_000 })
}
