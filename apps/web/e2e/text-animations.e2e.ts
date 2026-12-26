import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  gpuFlow,
  media,
  movePlayhead,
  openEditor,
  previewLuma,
  project,
  toolsHome,
  until,
} from './support/app'

const addText = async (page: Page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit', exact: true }).waitFor()
  await tools.getByRole('button', { name: 'Text', exact: true }).click()
  await tools.getByRole('button', { name: 'Add text' }).click()
  await expectProject(page, (p) => p.texts.length === 1, 'Add text')
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await inspector.getByRole('textbox', { name: 'Text' }).press('Escape')
  await tools.getByRole('button', { name: 'Animations', exact: true }).click()
  return inspector
}

const saved = (page: Page) =>
  until(
    () =>
      page.evaluate(async () => {
        const id = window.trimo.editorStore.state.history.present.id
        const found = await window.trimo.loadProject(id)
        return found._tag === 'Ok' ? found.project.texts[0]?.animLoop : null
      }),
    (loop) => loop?.kind === 'wave',
    'the loop is saved'
  )

flow('text entrances, exits and loops are chosen and saved', async (page) => {
  const inspector = await addText(page)
  const entrances = inspector.getByRole('radiogroup', {
    name: 'Animations: In',
  })
  await entrances.getByRole('radio', { name: 'Typewriter' }).click()
  await inspector.getByRole('radio', { name: 'Word', exact: true }).click()
  await inspector.getByRole('switch', { name: 'Blinking cursor' }).click()
  await expectProject(
    page,
    (p) =>
      p.texts[0]?.animIn.kind === 'typewriter' &&
      p.texts[0].animIn.unit === 'word' &&
      p.texts[0].animIn.cursor === true,
    'type by word with a cursor'
  )

  await inspector.getByRole('radio', { name: 'Out', exact: true }).click()
  await inspector
    .getByRole('radiogroup', { name: 'Animations: Out' })
    .getByRole('radio', { name: 'Zoom out' })
    .click()
  await expectProject(
    page,
    (p) => p.texts[0]?.animOut.kind === 'zoom',
    'zoom out'
  )

  await inspector.getByRole('radio', { name: 'Loop', exact: true }).click()
  await inspector.getByRole('radio', { name: 'Wave' }).click()
  await expectProject(
    page,
    (p) => p.texts[0]?.animLoop?.kind === 'wave',
    'a wave loop'
  )
  await inspector.getByRole('slider', { name: 'Speed' }).press('ArrowRight')
  await expectProject(
    page,
    (p) => p.texts[0]?.animLoop?.speed === 1.25,
    'a faster loop'
  )

  await saved(page)
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
  await expectProject(
    page,
    (p) =>
      p.texts[0]?.animIn.unit === 'word' &&
      p.texts[0].animOut.kind === 'zoom' &&
      p.texts[0].animLoop?.speed === 1.25,
    'the animations survive a reload'
  )
})

await gpuFlow('an entrance fades the text in on the canvas', async (page) => {
  const inspector = await addText(page)
  await inspector
    .getByRole('radiogroup', { name: 'Animations: In' })
    .getByRole('radio', { name: 'Fade' })
    .click()
  await inspector.getByRole('button', { name: 'Close', exact: true }).click()
  await toolsHome(page)
  await page.evaluate(() => window.trimo.select(null))
  const text = (await project(page)).texts[0]
  if (!text) throw new Error('there is no text')
  await movePlayhead(page, text.startUs)
  await Bun.sleep(500)
  const hidden = await previewLuma(page)
  await movePlayhead(page, text.startUs + 2_000_000)
  await until(
    () => previewLuma(page),
    (luma) => Math.abs(luma - hidden) > 0.5,
    'the settled text shows'
  )
  expect(await previewLuma(page)).not.toBe(hidden)
})
