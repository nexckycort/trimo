import { isDecoration } from '@trimo/core'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  history,
  media,
  openEditor,
} from './support/app'

const areas = (page: Page) => ({
  tools: page.getByRole('region', { name: 'Tools' }),
  inspector: page.getByRole('complementary', { name: 'Inspector' }),
})

const addDesign = async (page: Page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  const { tools } = areas(page)
  await tools.getByRole('button', { name: 'Edit', exact: true }).waitFor()
  await tools.getByRole('button', { name: 'Text', exact: true }).click()
  await tools.getByRole('button', { name: 'Text design' }).click()
}

const oneStep = async (page: Page, what: string, act: () => Promise<void>) => {
  const before = await history(page)
  await act()
  const after = await history(page)
  if (after.steps !== before.steps + 1)
    throw new Error(`${what} must be one undo step`)
}

const wordsOf = (project: Parameters<Parameters<typeof expectProject>[1]>[0]) =>
  project.texts
    .filter((text) => !isDecoration(text))
    .map((text) => text.text)
    .join('|')

flow('a text design is one block with words to edit', async (page) => {
  await addDesign(page)
  const { tools, inspector } = areas(page)
  await expectProject(
    page,
    (project) =>
      project.texts.length === 4 &&
      new Set(project.texts.map((text) => text.block)).size === 1 &&
      wordsOf(project) === 'one slow|Sunday|at home',
    'add a design as one block'
  )
  await inspector
    .getByRole('radio', { name: 'Stacked tags', checked: true })
    .waitFor()

  await tools.getByRole('button', { name: 'Edit', exact: true }).click()
  const field = inspector.getByRole('textbox', { name: 'Text' })
  await field.fill('my own')
  await field.press('Control+Enter')
  await inspector.getByRole('radio', { name: 'Christmas' }).click()
  await oneStep(page, 'Changing the design', () =>
    inspector.getByRole('radio', { name: 'Snow day' }).click()
  )
  await expectProject(
    page,
    (project) => wordsOf(project) === 'my own|SNOW',
    'keep the edited words in the new design'
  )

  const box = (await page.getByTestId('transform-box').boundingBox())!
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const before = await page.evaluate(() =>
    window.trimo.editorStore.state.history.present.texts.map((text) => text.y)
  )
  await oneStep(page, 'Dragging the block', async () => {
    await page.mouse.move(middle.x, middle.y)
    await page.mouse.down()
    await page.mouse.move(middle.x, middle.y - 30, { steps: 5 })
    await page.mouse.up()
  })
  await expectProject(
    page,
    (project) => {
      const moved = project.texts.map((text, index) => before[index]! - text.y)
      return (
        Math.min(...moved) > 0.01 &&
        Math.max(...moved) - Math.min(...moved) < 1e-6
      )
    },
    'move every layer the same distance'
  )

  await oneStep(page, 'Duplicating', () =>
    tools.getByRole('button', { name: 'Duplicate' }).click()
  )
  await expectProject(
    page,
    (project) =>
      project.texts.length === 8 &&
      new Set(project.texts.map((text) => text.block)).size === 2,
    'duplicate the block'
  )
  await oneStep(page, 'Deleting', () =>
    tools.getByRole('button', { name: 'Delete' }).click()
  )
  await expectProject(
    page,
    (project) => project.texts.length === 4,
    'delete the whole copy'
  )
})

flow('a block is saved as a template and ungrouped', async (page) => {
  await addDesign(page)
  const { tools, inspector } = areas(page)
  await inspector
    .getByRole('button', { name: 'Add Comic burst to favorites' })
    .click()
  await inspector.getByRole('radio', { name: 'Favorites' }).click()
  await inspector.getByRole('radio', { name: 'Comic burst' }).click()
  await expectProject(
    page,
    (project) => wordsOf(project) === 'you guys|So good',
    'apply a favorite design'
  )
  await inspector.getByRole('radio', { name: 'My templates' }).click()
  await inspector.getByRole('button', { name: 'Save as template' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('Mine')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await inspector.getByRole('radio', { name: 'Mine', checked: true }).waitFor()

  await oneStep(page, 'Ungrouping', () =>
    tools.getByRole('button', { name: 'Ungroup' }).click()
  )
  await expectProject(
    page,
    (project) =>
      project.texts.length === 3 &&
      project.texts.every((text) => text.block === undefined),
    'ungroup the layers'
  )
  await inspector.getByRole('radio', { name: 'Mine' }).click()
  await expectProject(
    page,
    (project) =>
      project.texts.length === 5 &&
      project.texts.filter((text) => text.block !== undefined).length === 3,
    'turn a single text into the saved block'
  )
})

flow('a design is applied once and its texts resize', async (page) => {
  await addDesign(page)
  const { tools, inspector } = areas(page)
  const tile = inspector.getByRole('radio', { name: 'Stacked tags' })
  const before = await history(page)
  await tile.click()
  await page.keyboard.press('Enter')
  if ((await history(page)).steps !== before.steps)
    throw new Error('Applying the same design again must change nothing')

  await page.evaluate(() =>
    window.trimo.edit((project) => ({
      ...project,
      texts: project.texts.map((text) => ({
        ...text,
        keyframes: [0, 1_000_000].map((offsetUs) => ({
          offsetUs,
          x: text.x,
          y: text.y,
          size: text.size,
          easing: 'linear' as const,
        })),
      })),
    }))
  )
  await tools.getByRole('button', { name: 'Style', exact: true }).click()
  await oneStep(page, 'Choosing a size', () =>
    inspector.getByRole('radio', { name: 'Large' }).click()
  )
  await expectProject(
    page,
    (project) =>
      project.texts.filter((text) =>
        text.keyframes.every(
          (keyframe) => Math.abs(keyframe.size - 0.09) < 1e-6
        )
      ).length === 1,
    'resize the selected text at every keyframe'
  )
})
