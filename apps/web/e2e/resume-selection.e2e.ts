import { layoutClips } from '@trimo/core'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  media,
  openEditor,
  project,
  until,
} from './support/app'

const savedSession = (page: Page) =>
  page.evaluate(() =>
    window.trimo
      .savedView(window.trimo.editorStore.state.history.present.id)
      .catch(() => null)
  )

const importTwoClips = async (page: Page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
  )
  await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
}

flow(
  'reopening a project brings back the selection and its panel',
  async (page) => {
    await importTwoClips(page)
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
    await page
      .getByRole('region', { name: 'Tools' })
      .getByRole('button', { name: 'Animation', exact: true })
      .click()
    await until(
      () => savedSession(page),
      (session) =>
        session !== null &&
        session.selection?.id === second.id &&
        session.panelId === 'clip.animation',
      'the selection and panel are saved'
    )

    await page.getByRole('link', { name: 'Back to my videos' }).click()
    await page.getByRole('link', { name: /^Open / }).click()
    await page.waitForURL(/\/editor\//)
    await page
      .getByRole('complementary', { name: 'Inspector' })
      .getByRole('radio', { name: 'Fade' })
      .waitFor()
    await until(
      () => page.evaluate(() => window.trimo.editorStore.state.selection),
      (selection) => selection?.scope === 'clip' && selection.id === second.id,
      'the second clip is selected again'
    )
  }
)

flow('reopening a project brings back the open tool menu', async (page) => {
  await importTwoClips(page)
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Audio', exact: true }).click()
  await until(
    () => savedSession(page),
    (session) => session !== null && session.menu !== null,
    'the open menu is saved'
  )

  await page.reload()
  await tools.getByRole('button', { name: 'Back', exact: true }).waitFor()
})

flow('a deleted selection is not brought back', async (page) => {
  await importTwoClips(page)
  const first = (await project(page)).clips[0]
  if (!first) throw new Error('there is no clip')
  await page.evaluate(
    (id) =>
      window.trimo.editorStore.setState((state) => ({
        ...state,
        selection: { scope: 'clip', id },
      })),
    first.id
  )
  await until(
    () => savedSession(page),
    (session) => session?.selection?.id === first.id,
    'the selection is saved'
  )
  await page.evaluate(() =>
    window.trimo.edit((current) => ({
      ...current,
      clips: current.clips.slice(1),
    }))
  )
  await until(
    () => savedSession(page),
    (session) => session !== null && session.selection === null,
    'the cleared selection is saved'
  )
})
