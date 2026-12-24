import { textTemplateOf } from '@trimo/core'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  history,
  media,
  openEditor,
  until,
} from './support/app'

const FILE = 'text-templates.json'

const areas = (page: Page) => ({
  tools: page.getByRole('region', { name: 'Tools' }),
  inspector: page.getByRole('complementary', { name: 'Inspector' }),
})

const addText = async (page: Page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  const { tools } = areas(page)
  await tools.getByRole('button', { name: 'Edit', exact: true }).waitFor()
  await tools.getByRole('button', { name: 'Text', exact: true }).click()
  await tools.getByRole('button', { name: 'Add text' }).click()
}

const stored = (page: Page, name: string) =>
  page.evaluate(async (wanted) => {
    const root = await navigator.storage.getDirectory()
    const names = await Array.fromAsync(root.keys())
    const match = names.find((file) => new RegExp(wanted).test(file))
    if (!match) return null
    return (await (await root.getFileHandle(match)).getFile()).text()
  }, name)

const store = (page: Page, json: string) =>
  page.evaluate(
    async ([name, text]) => {
      const root = await navigator.storage.getDirectory()
      const handle = await root.getFileHandle(name, { create: true })
      const writable = await handle.createWritable()
      await writable.write(text)
      await writable.close()
    },
    [FILE, json] as const
  )

flow('a saved text template restyles another text', async (page) => {
  await addText(page)
  const { inspector } = areas(page)
  await inspector.getByRole('radio', { name: 'Impact' }).click()
  await page.evaluate(() =>
    window.trimo.edit((project) => ({
      ...project,
      texts: project.texts.map((text) => ({
        ...text,
        size: 0.09,
        rotation: 12,
        animLoop: { kind: 'pulse' as const, speed: 2 },
      })),
    }))
  )
  await inspector.getByRole('radio', { name: 'My templates' }).click()
  await inspector.getByText(/^Save the style and animations/).waitFor()
  await inspector.getByRole('button', { name: 'Save as template' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('Intro')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await inspector.getByRole('radio', { name: 'Intro', checked: true }).waitFor()

  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
  await addText(page)
  await inspector.getByRole('radio', { name: 'My templates' }).click()
  const before = await history(page)
  await inspector.getByRole('radio', { name: 'Intro' }).click()
  await expectProject(
    page,
    ({ texts: [text] }) =>
      text?.text === 'Your text' &&
      text.font === 'Anton-Regular' &&
      text.size === 0.09 &&
      text.rotation === 12 &&
      text.animIn.kind === 'pop' &&
      text.animLoop?.kind === 'pulse',
    'apply the saved template and keep the words'
  )
  const after = await history(page)
  if (after.steps !== before.steps + 1)
    throw new Error('Applying a template must be one undo step')

  await inspector.getByRole('button', { name: 'Intro options' }).click()
  await page.getByRole('menuitem', { name: 'Rename template' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('Outro')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await inspector.getByRole('radio', { name: 'Outro' }).waitFor()
  await inspector.getByRole('button', { name: 'Outro options' }).click()
  await page.getByRole('menuitem', { name: 'Delete template' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete “Outro”?' })
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await inspector.getByText(/^Save the style and animations/).waitFor()
})

flow('text templates are starred and listed under Favorites', async (page) => {
  await addText(page)
  const { inspector } = areas(page)
  await inspector.getByRole('radio', { name: 'Favorites' }).click()
  await inspector.getByText('Tap the star on a template').waitFor()
  await inspector.getByRole('radio', { name: 'All', exact: true }).click()
  await inspector
    .getByRole('button', { name: 'Add Retro to favorites' })
    .click()
  await inspector.getByRole('radio', { name: 'Favorites' }).click()
  await inspector.getByRole('radio', { name: 'Retro' }).click()
  await expectProject(
    page,
    (project) =>
      project.texts[0] && textTemplateOf(project.texts[0]) === 'retro',
    'apply a favorite template'
  )
  if (await inspector.getByRole('radio', { name: 'Impact' }).count())
    throw new Error('Only starred templates belong in Favorites')
  await until(
    () => stored(page, FILE),
    (json) => json?.includes('"favorites":["retro"]'),
    'favorites are stored'
  )
})

flow('a newer or damaged templates file is kept', async (page) => {
  await addText(page)
  const { inspector } = areas(page)
  const newer = '{"version":2}'
  await store(page, newer)
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
  await addText(page)
  await inspector.getByRole('radio', { name: 'My templates' }).click()
  await inspector.getByText(/saved by a newer version of Trimo/).waitFor()
  if ((await stored(page, FILE)) !== newer)
    throw new Error('A newer file must not change')

  const damaged = '{"version":1'
  await store(page, damaged)
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
  await addText(page)
  await inspector.getByRole('radio', { name: 'My templates' }).click()
  await inspector.getByRole('button', { name: 'Start over' }).click()
  await inspector.getByRole('button', { name: 'Save as template' }).waitFor()
  if ((await stored(page, '\\.damaged$')) !== damaged)
    throw new Error('A damaged file must be kept')
})
