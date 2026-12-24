import { expect } from 'bun:test'
import { layoutClips } from '@trimo/core'
import {
  chooseAdded,
  expectProject,
  flow,
  media,
  movePlayhead,
  openEditor,
  project,
  until,
} from './support/app'

const playheadUs = (page: Parameters<typeof movePlayhead>[0]) =>
  page.evaluate(() => window.trimo.playheadUs())

flow('previewing a clip animation plays its window', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
  )
  await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
  const second = layoutClips((await project(page)).clips)[1]
  if (!second) throw new Error('there is no second clip')
  await page.evaluate(
    (id) =>
      window.trimo.editorStore.setState((state) => ({
        ...state,
        selection: { scope: 'clip', id },
      })),
    second.id
  )
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await page
    .getByRole('region', { name: 'Tools' })
    .getByRole('button', { name: 'Animation', exact: true })
    .click()
  const preview = inspector.getByRole('button', { name: 'Preview' })
  expect(await preview.isDisabled()).toBe(true)

  await inspector.getByRole('radio', { name: 'Fade' }).click()
  await expectProject(
    page,
    (p) => p.clips[1]?.animIn?.kind === 'fade',
    'fade in'
  )
  await movePlayhead(page, 0)
  await preview.click()
  await until(
    () => playheadUs(page),
    (us) => Math.abs(us - second.startUs) < 100_000,
    'the in preview starts at the clip start'
  )

  await inspector.getByRole('radio', { name: 'Out', exact: true }).click()
  expect(await preview.isDisabled()).toBe(true)
  await inspector.getByRole('radio', { name: 'Fade' }).click()
  await expectProject(
    page,
    (p) => p.clips[1]?.animOut?.kind === 'fade',
    'fade out'
  )
  const outUs = (await project(page)).clips[1]?.animOut?.durationUs ?? 0
  expect(outUs).toBeGreaterThan(0)
  await movePlayhead(page, 0)
  await preview.click()
  await until(
    () => playheadUs(page),
    (us) => Math.abs(us - (second.endUs - outUs - 300_000)) < 100_000,
    'the out preview starts before the out animation'
  )
})

flow('previewing a text animation plays its window', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await tools.getByRole('button', { name: 'Text', exact: true }).click()
  await movePlayhead(page, 1_000_000)
  await tools.getByRole('button', { name: 'Add text' }).click()
  await expectProject(page, (p) => p.texts.length === 1, 'Add text')
  const text = (await project(page)).texts[0]
  if (!text) throw new Error('there is no text')
  await inspector.getByRole('textbox', { name: 'Text' }).press('Escape')
  await tools.getByRole('button', { name: 'Animations', exact: true }).click()
  await inspector
    .getByRole('radiogroup', { name: 'Animations: In' })
    .getByRole('radio', { name: 'Fade' })
    .click()
  await expectProject(
    page,
    (p) => p.texts[0]?.animIn.kind === 'fade',
    'fade in'
  )
  await movePlayhead(page, 0)
  await inspector.getByRole('button', { name: 'Preview: In' }).click()
  await until(
    () => playheadUs(page),
    (us) => Math.abs(us - text.startUs) < 100_000,
    'the preview starts at the text start'
  )
})
