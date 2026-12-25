import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb } from './support/adb.ts'
import { box, createProject, killAndRelaunch } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { openSeededProject } from './support/saved-project.ts'
import { pickDownload, pushDownload } from './support/subtitles.ts'
import { dragWithoutFling, openTool } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  await addText(screen, 'Hola e2e')
})

test('fonts are searched by name, kept as favorites and change the text on screen', async ({
  device,
  screen,
}) => {
  const preview = screen.getByTestId('preview')
  await openTool(screen, device, screen.getByTestId('tool-text.font'))
  const before = await preview.screenshot('before')
  await screen.getByTestId('font-search').fill('monot')
  await expect(screen.getByTestId('font-Anton-Regular')).toBeHidden()
  await screen.getByTestId('font-Monoton-Regular').tap()
  await expect(screen.getByTestId('font-Monoton-Regular')).toBeChecked()
  await expect
    .poll(async () => pixelDifference(before, await preview.screenshot('font')))
    .toBeGreaterThan(CHANGED)
  await screen.getByTestId('font-Monoton-Regular-favorite').tap()
  await screen.getByTestId('font-search').fill('')
  await screen.getByTestId('font-tab-favorites').tap()
  await expect(screen.getByTestId('font-Monoton-Regular')).toBeVisible()
  await expect(screen.getByTestId('font-Anton-Regular')).toBeHidden()
})

test('the font list can be raised to show more fonts', async ({
  device,
  screen,
}) => {
  await openTool(screen, device, screen.getByTestId('tool-text.font'))
  const title = screen.getByRole('heading', 'Font')
  await expect
    .poll(async () => (await box(title)).y - (await box(title)).y)
    .toBe(0)
  const resting = await box(title)
  const x = Math.round(resting.x + resting.width / 2)
  const y = Math.round(resting.y + resting.height / 2)
  dragWithoutFling(device, { x, y }, { x, y: y - 8 * resting.height })
  await expect
    .poll(async () => resting.y - (await box(title)).y)
    .toBeGreaterThan(4 * resting.height)
  await expect(title).toBeVisible()
})

test('the style panel shows its last row whole', async ({ device, screen }) => {
  await openTool(screen, device, screen.getByTestId('tool-text.style'))
  const outline = await box(screen.getByRole('switch', 'Outline'))
  await expect
    .poll(async () =>
      Math.abs(
        (await box(screen.getByRole('switch', 'Shadow'))).height -
          outline.height
      )
    )
    .toBeLessThan(2)
})

test('the search field stays above the keyboard', async ({
  device,
  screen,
}) => {
  const previousKeyboard = showKeyboard(device)
  await openTool(screen, device, screen.getByTestId('tool-text.font'))
  const search = screen.getByTestId('font-search')
  const resting = await box(search)
  await search.tap()
  await expect
    .poll(async () => resting.y - (await box(search)).y)
    .toBeGreaterThan(resting.height)
  await device.dismissKeyboard()
  await expect
    .poll(async () => Math.abs(resting.y - (await box(search)).y))
    .toBeLessThan(2)
  adb(device, 'shell', 'ime', 'set', previousKeyboard)
})

test('an imported font is used, not repeated, and kept for the next projects', async ({
  app,
  device,
  screen,
}) => {
  pushDownload(
    device,
    FONT,
    readFileSync(resolve(FONTS, 'Monoton-Regular.ttf'))
  )
  pushDownload(device, BROKEN, 'not a font')
  await openTool(screen, device, screen.getByTestId('tool-text.font'))
  await screen.getByTestId('font-tab-mine').tap()
  await screen.getByTestId('font-import').tap()
  await pickDownload(screen, FONT)
  await expect(screen.getByRole('radio', 'Monoton')).toBeChecked()
  await importUntilTold(screen, FONT, 'Monoton is already in My fonts')
  await importUntilTold(
    screen,
    BROKEN,
    'This file isn’t a valid TTF or OTF font.'
  )
  await screen.getByRole('button', 'Done').tap()
  await screen.getByRole('button', 'Close').tap()
  await killAndRelaunch(app, device)
  await createProject(screen)
  await addText(screen, 'Otro')
  await openTool(screen, device, screen.getByTestId('tool-text.font'))
  await screen.getByTestId('font-tab-mine').tap()
  await screen.getByRole('radio', 'Monoton').tap()
  await expect(screen.getByRole('radio', 'Monoton')).toBeChecked()
})

const FONT = 'trimo-e2e-font.ttf'
const BROKEN = 'trimo-e2e-broken.ttf'
const FONTS = resolve(import.meta.dirname, '../../modules/trimo-engine/fonts')
const CHANGED = 0.001

const importUntilTold = (screen: Screen, file: string, message: string) =>
  expect(async () => {
    await screen.getByTestId('font-import').tap()
    await pickDownload(screen, file)
    await expect(screen.getByText(message)).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 120_000 })

const addText = async (screen: Screen, text: string) => {
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('textbox', 'Text').fill(text)
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
}

const showKeyboard = (device: Device) => {
  adb(
    device,
    'shell',
    'settings',
    'put',
    'secure',
    'show_ime_with_hard_keyboard',
    '1'
  )
  const keyboard = adb(device, 'shell', 'ime', 'list', '-s')
    .split('\n')
    .find((id) => id.includes('.inputmethod.latin'))
  if (!keyboard) throw new Error('The device has no on-screen keyboard')
  const previous = adb(
    device,
    'shell',
    'settings',
    'get',
    'secure',
    'default_input_method'
  )
  adb(device, 'shell', 'ime', 'set', keyboard.trim())
  return previous.trim()
}
