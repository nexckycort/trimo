import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { box } from './support/app.ts'
import { openSeededProject } from './support/saved-project.ts'
import { dragWithoutFling, openTool } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.design').tap()
  await expect(screen.getByTestId('text-template-stackedTags')).toBeSelected()
})

test('a text design keeps the edited words and moves as one block', async ({
  device,
  screen,
}) => {
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-text.edit').tap()
  await screen.getByRole('textbox', 'Text').fill('My words')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()

  await screen.getByTestId('tool-text.templates').tap()
  await screen.getByTestId('text-design-category-vlog').tap()
  await screen.getByTestId('text-template-postcard').tap()
  await expect(screen.getByTestId('text-template-postcard')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-text.edit').tap()
  await expect(screen.getByRole('textbox', 'Text')).toHaveValue('My words')
  await screen.getByRole('button', 'Cancel').tap()

  const block = screen.getByLabel(/^Text position/)
  const before = await box(block)
  const center = centerOf(before)
  const distance = Math.round(before.height / 2)
  dragWithoutFling(device, center, {
    x: center.x,
    y: center.y - distance,
  })
  await expect
    .poll(async () => (await box(block)).y)
    .toBeLessThan(before.y - distance / 2)
  await screen.getByRole('button', 'Undo').tap()
  await expect
    .poll(async () => Math.abs((await box(block)).y - before.y))
    .toBeLessThan(TOLERANCE_PX)
})

test('a long phrase pushes the other words of the design away', async ({
  screen,
}) => {
  await screen.getByRole('button', 'Done').tap()
  const block = screen.getByLabel(/^Text position/)
  const before = await box(block)
  await screen.getByTestId('tool-text.edit').tap()
  await screen
    .getByRole('textbox', 'Text')
    .fill('A long phrase that needs three lines or even more to fit')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
  await expect
    .poll(async () => (await box(block)).height)
    .toBeGreaterThan(before.height * 1.1)
  await screen.getByRole('button', 'Undo').tap()
  await expect
    .poll(async () => Math.abs((await box(block)).height - before.height))
    .toBeLessThan(TOLERANCE_PX)
})

test('a design made larger opens room for a phrase that wraps', async ({
  device,
  screen,
}) => {
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-text.edit').tap()
  await screen
    .getByRole('textbox', 'Text')
    .fill('one slow and very long morning at the beach')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()

  const block = screen.getByLabel(/^Text position/)
  const added = await box(block)
  dragWithoutFling(
    device,
    centerOf(added),
    centerOf(await box(screen.getByTestId('preview')))
  )
  await expect
    .poll(async () => (await box(block)).y)
    .toBeLessThan(added.y - added.height / 2)
  const before = await box(block)
  const center = centerOf(before)
  const corner = centerOf(
    await box(screen.getByLabel('Rotate and resize text'))
  )
  dragWithoutFling(device, corner, {
    x: Math.round(center.x + (corner.x - center.x) * GROWTH),
    y: Math.round(center.y + (corner.y - center.y) * GROWTH),
  })
  await expect
    .poll(async () => (await box(block)).height)
    .toBeGreaterThan(before.height * GROWTH)
  await screen.getByRole('button', 'Undo').tap()
  await expect
    .poll(async () => Math.abs((await box(block)).height - before.height))
    .toBeLessThan(TOLERANCE_PX)
})

test('a tap picks a layer and a second tap edits its words', async ({
  device,
  screen,
}) => {
  await screen.getByRole('button', 'Done').tap()
  const middle = centerOf(await box(screen.getByLabel(/^Text position/)))
  const field = screen.getByRole('textbox', 'Text')
  await screen.tapAt(middle)
  await expect(async () => {
    if (!(await field.isVisible())) await screen.tapAt(middle)
    await expect(field).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 20_000 })
  await expect(field).toHaveValue('Sunday')
  await screen.getByRole('button', 'Cancel').tap()

  const ungroup = screen.getByTestId('tool-text.ungroup')
  await openTool(screen, device, ungroup)
  await expect(ungroup).toBeHidden()
  await screen.getByRole('button', 'Undo').tap()
  await expect(ungroup).toBeVisible()
})

test('a block is saved as a template and turns a plain text into it', async ({
  device,
  screen,
}) => {
  await screen.getByTestId('text-template-tab-mine').tap()
  await screen.getByTestId('text-template-save').tap()
  await screen.getByRole('textbox', 'Template name').fill('Block')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('button', 'Block')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await openTool(screen, device, screen.getByTestId('tool-text.delete'))
  await expect(screen.getByLabel(/^Text position/)).toBeHidden()

  await screen.getByTestId('tool-text.add').tap()
  await screen.getByRole('textbox', 'Text').fill('Alone')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('heading', 'Edit text')).toBeHidden()
  await expect(screen.getByTestId('tool-text.ungroup')).toBeHidden()
  await screen.getByTestId('tool-text.templates').tap()
  await screen.getByTestId('text-template-tab-mine').tap()
  await screen.getByRole('button', 'Block').tap()
  await expect(screen.getByRole('button', 'Block')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-text.edit').tap()
  await expect(screen.getByRole('textbox', 'Text')).toHaveValue('Alone')
})

const TOLERANCE_PX = 4
const GROWTH = 1.7

const centerOf = (area: Awaited<ReturnType<typeof box>>) => ({
  x: Math.round(area.x + area.width / 2),
  y: Math.round(area.y + area.height / 2),
})
