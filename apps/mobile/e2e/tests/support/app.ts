import type { Device } from '@e2e-dev/mobile'
import { type App, expect, type Locator, type Screen } from 'e2e'
import { density, adb, clearLog, PACKAGE, wipeAppData } from './adb.ts'
import { seedMedia } from './media.ts'

export const freshApp = async ({
  app,
  device,
  screen,
}: {
  app: App
  device: Device
  screen: Screen
}) => {
  adb(device, 'shell', 'input keyevent KEYCODE_HOME')
  adb(device, 'shell', 'am', 'force-stop', 'com.google.android.apps.photos')
  wipeAppData(device)
  clearLog(device)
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

export const tapOnceSettled = async (locator: Locator) => {
  await expect(locator).toBeVisible()
  await expect(async () => {
    if (await locator.isVisible()) await locator.tap({ timeout: 2_000 })
  }).toPass({ timeout: 15_000 })
}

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
      if (!(await counted.isVisible())) await tile.tap({ timeout: 10_000 })
      await expect(counted).toBeVisible({ timeout: 5_000 })
    }).toPass({ timeout: 40_000 })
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
  const progress = screen.getByRole('progressbar', 'Optimizing media…')
  await expect(progress)
    .toBeVisible({ timeout: 3_000 })
    .catch(() => undefined)
  await expect(progress).toBeHidden({ timeout: 90_000 })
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

type Frame = { x: number; y: number; width: number; height: number }

export const center = (frame: Frame) => at(frame, 0.5, 0.5)

export const at = (frame: Frame, x: number, y: number) => ({
  x: Math.round(frame.x + frame.width * x),
  y: Math.round(frame.y + frame.height * y),
})

export const addText = async (screen: Screen, text: string) => {
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('textbox', 'Text').fill(text)
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
}

const GESTURE_CLEARANCE_DP = 40

export const expectAboveGestureBar = (
  device: Device,
  area: { y: number; height: number }
) => {
  const height = Number(
    /(\d+)x(\d+)\s*$/.exec(adb(device, 'shell', 'wm', 'size'))?.[2]
  )
  expect(height - area.y - area.height).toBeGreaterThan(
    GESTURE_CLEARANCE_DP * density(device)
  )
}

export const openTemplate = async (
  screen: Screen,
  id: string,
  items: RegExp[]
) => {
  await screen.getByText('Templates', { exact: true }).first().tap()
  const card = screen.getByTestId(id)
  await screen.scrollUntilVisible(card)
  await card.tap()
  await pickSeededMany(screen, items)
  await screen.getByRole('button', 'Next').tap()
}
