import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Locator, type Screen } from 'e2e'
import { center, at } from './support/app.ts'
import { colorShare, yellowShare } from './support/pixels.ts'
import { openSavedFixture } from './support/saved-project.ts'
import { dragWithoutFling, openTool, scrubBy } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSavedFixture({ app, device, screen }, 'captions')
})

test('captions move together, an unlinked one stays put, and linking snaps it back', async ({
  device,
  screen,
}) => {
  const frame = await box(screen.getByTestId('preview'))
  const caption = screen.getByLabel(/^Text position/)
  const linked = screen.getByTestId('tool-text.linked')
  const unlinked = screen.getByTestId('tool-text.unlinked')
  const toast = screen.getByTestId('toast')

  await selectCaption(screen, at(frame, 0.5, CAPTION_Y), linked)
  const raised = await dragCaption(device, caption, at(frame, 0.5, 0.4))

  await device.back()
  await scrubBy(screen, device, 2)
  await selectCaption(screen, raised, linked)
  await expect.poll(() => distance(caption, raised)).toBeLessThan(SAME_PX)

  await linked.tap()
  await expect(toast).toHaveText('Unlinked')
  await expect(unlinked).toBeVisible()
  const lowered = await dragCaption(device, caption, at(frame, 0.5, 0.65))

  await device.back()
  await scrubBy(screen, device, 1.8)
  await selectCaption(screen, raised, linked)
  const top = await dragCaption(device, caption, at(frame, 0.5, 0.22))

  await device.back()
  await scrubBy(screen, device, -1.5)
  await selectCaption(screen, lowered, unlinked)
  await expect.poll(() => distance(caption, lowered)).toBeLessThan(SAME_PX)

  await unlinked.tap()
  await expect(toast).toHaveText('Linked')
  await expect(linked).toBeVisible()
  await expect.poll(() => distance(caption, top)).toBeLessThan(SAME_PX)

  await screen.getByRole('button', 'Undo').tap()
  await expect(unlinked).toBeVisible()
  await expect.poll(() => distance(caption, lowered)).toBeLessThan(SAME_PX)
})

test('tapping a caption line moves the playhead to it', async ({
  device,
  screen,
}) => {
  await openTool(screen, device, screen.getByTestId('tool-text'))
  await openTool(screen, device, screen.getByTestId('tool-text.captionLines'))
  const line = screen.getByRole('button', /^Caption at 00:03/)
  await screen.scrollUntilVisible(line)
  await line.tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:03 \//)
})

test('the caption panel keeps text, style and animation in their own tabs', async ({
  device,
  screen,
}) => {
  await openTool(screen, device, screen.getByTestId('tool-text'))
  await openTool(screen, device, screen.getByTestId('tool-text.captionLines'))
  const textTab = screen.getByRole('tab', 'Text')
  await expect
    .poll(async () => colorShare(await textTab.screenshot('selected-text')))
    .toBeGreaterThan(0.5)
  const line = screen.getByRole('button', /^Caption at 00:03/)
  await screen.scrollUntilVisible(line)

  const styleTab = screen.getByRole('tab', 'Style')
  await styleTab.tap()
  await expect
    .poll(async () => colorShare(await styleTab.screenshot('selected-style')))
    .toBeGreaterThan(0.5)
  await screen.scrollUntilVisible(screen.getByRole('switch', 'Background'))
  await expect(line).toBeHidden()

  await screen.getByRole('tab', 'Animations').tap()
  await expect(screen.getByRole('tab', 'In')).toBeVisible()
  await expect(screen.getByRole('switch', 'Background')).toBeHidden()

  await textTab.tap()
  await screen.scrollUntilVisible(line)
  await line.tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:03 \//)
  await line.tap()
  await expect(screen.getByRole('textbox', 'Edit captions')).toBeVisible()
})

test('a spoken word style colors the word in the video', async ({
  device,
  screen,
}) => {
  await openTool(screen, device, screen.getByTestId('tool-text'))
  await openTool(screen, device, screen.getByTestId('tool-text.captions'))
  const preview = screen.getByTestId('preview')
  const karaoke = screen.getByTestId('caption-style-karaoke')
  await expect(karaoke).toBeVisible()
  await expect(screen.getByText('Spoken word')).toBeHidden()
  const before = yellowShare(await preview.screenshot('plain-caption'))

  await karaoke.tap()
  await screen.scrollUntilVisible(screen.getByText('Spoken word'))
  await expect
    .poll(async () => yellowShare(await preview.screenshot('spoken-word')))
    .toBeGreaterThan(before + 0.001)

  await screen.scrollUntilVisible(screen.getByTestId('caption-style-classic'), {
    direction: 'up',
  })
  await screen.getByTestId('caption-style-classic').tap()
  await expect(screen.getByText('Spoken word')).toBeHidden()
})

const CAPTION_Y = 0.82
const MOVED_PX = 60
const SAME_PX = 12

type Point = { x: number; y: number }

const selectCaption = (screen: Screen, point: Point, tool: Locator) =>
  expect(async () => {
    if (!(await tool.isVisible())) await screen.tapAt(point)
    await expect(tool).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 20_000 })

const dragCaption = async (device: Device, caption: Locator, to: Point) => {
  const from = center(await box(caption))
  dragWithoutFling(device, from, to)
  await expect.poll(() => distance(caption, from)).toBeGreaterThan(MOVED_PX)
  return center(await box(caption))
}

const distance = async (locator: Locator, point: Point) =>
  Math.abs(center(await box(locator)).y - point.y)

const box = async (locator: Locator) => {
  await expect(locator).toBeVisible()
  const value = await locator.boundingBox()
  if (!value) throw new Error('The element has no box')
  return value
}
