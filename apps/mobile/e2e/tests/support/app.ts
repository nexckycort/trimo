import type { Device } from '@e2e-dev/mobile'
import { type App, expect, type Locator, type Screen } from 'e2e'
import { adb, PACKAGE } from './adb.ts'
import { seedMedia } from './media.ts'

export const SAVED_PROJECT = '/data/local/tmp/trimo-e2e-project.tar'

export const freshApp = async ({
  app,
  device,
  screen,
}: {
  app: App
  device: Device
  screen: Screen
}) => {
  adb(device, 'shell', 'input keyevent KEYCODE_HOME && sleep 1')
  adb(device, 'shell', 'am', 'force-stop', 'com.google.android.apps.photos')
  await app.clearState()
  adb(device, 'shell', `su 0 rm -f ${SAVED_PROJECT}`)
  adb(
    device,
    'shell',
    'cmd',
    'locale',
    'set-app-locales',
    PACKAGE,
    '--locales',
    'en-US'
  )
  seedMedia(device)
  await app.open()
  await expect(screen.getByRole('button', 'New project')).toBeVisible({
    timeout: 30_000,
  })
}

export const tapOnceSettled = (locator: Locator) =>
  expect(() => locator.tap({ timeout: 2_000 })).toPass({ timeout: 15_000 })

export const SEEDED = {
  a: /Jan 1, 2030,? 12:02(?::00)? AM/,
  b: /Jan 1, 2030,? 12:01(?::00)? AM/,
  logo: /Jan 1, 2030,? 12:00(?::00)? AM/,
  silent: /Dec 31, 2029,? 11:59(?::00)? PM/,
}

export const pickSeeded = async (screen: Screen, item: RegExp) => {
  const tile = screen.getByLabel(item).first()
  await expect(tile).toBeVisible({ timeout: 20_000 })
  await expect(async () => {
    if (await tile.isVisible()) await tile.tap({ timeout: 2_000 })
    await expect(tile).toBeHidden({ timeout: 3_000 })
  }).toPass({ timeout: 20_000 })
}

export const pickSeededMany = async (screen: Screen, items: RegExp[]) => {
  for (const [index, item] of items.entries()) {
    const counted = screen
      .getByLabel(new RegExp(`^${index + 1} photos or videos selected`))
      .or(screen.getByRole('button', `Add (${index + 1})`))
    const tile = screen.getByLabel(item).first()
    await expect(tile).toBeVisible({ timeout: 20_000 })
    await expect(async () => {
      if (!(await counted.isVisible())) await tile.tap({ timeout: 2_000 })
      await expect(counted).toBeVisible({ timeout: 2_000 })
    }).toPass({ timeout: 20_000 })
  }
  await screen
    .getByRole('button', /^(Done|Add \(\d+\))$/)
    .or(screen.getByText('Done', { exact: true }))
    .first()
    .tap()
}

export const createProject = async (
  screen: Screen,
  items = [SEEDED.a, SEEDED.b]
) => {
  await screen.getByRole('button', 'New project').tap()
  await pickSeededMany(screen, items)
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await mediaOptimized(screen)
}

export const mediaOptimized = async (screen: Screen) => {
  const skip = screen.getByRole('button', 'Skip')
  await expect(skip)
    .toBeVisible({ timeout: 3_000 })
    .catch(() => undefined)
  await expect(skip).toBeHidden({ timeout: 90_000 })
}

export const killAndRelaunch = async (app: App, device: Device) => {
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  await app.open()
}

export const box = async (locator: Locator) => {
  const value = await locator.boundingBox()
  if (!value) throw new Error('The element has no box')
  return value
}
