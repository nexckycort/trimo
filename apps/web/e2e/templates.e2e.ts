import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  media,
  openEditor,
  project,
  until,
} from './support/app'

const editorWithClips = async (page: Page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-logo.png`]
  )
  await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
  return project(page)
}

const templates = (page: Page) =>
  page.getByRole('list', { name: 'Templates', exact: true })

const goHome = async (page: Page) => {
  await page.getByRole('link', { name: 'Back to my videos' }).click()
  await page.getByRole('button', { name: 'New project' }).waitFor()
}

flow('templates: save a project as a template', async (page) => {
  const source = await editorWithClips(page)
  const name = `Template · ${source.name}`

  await page.getByRole('button', { name: 'Save as template' }).click()
  await page.getByText(`Saved as “${name}”`).waitFor()
  await goHome(page)
  await templates(page).getByText(name, { exact: true }).waitFor()
  await templates(page).getByText('2 videos').waitFor()

  await page
    .getByRole('button', { name: `More options for ${source.name}` })
    .click()
  await page.getByRole('menuitem', { name: 'Save as template' }).click()
  await templates(page).getByText(`${name} (2)`, { exact: true }).waitFor()

  await templates(page)
    .getByRole('button', { name: `More options for ${name} (2)` })
    .click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Intro')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await templates(page).getByText('Intro', { exact: true }).waitFor()

  await templates(page)
    .getByRole('button', { name: `More options for ${name}` })
    .click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await templates(page)
    .getByText(name, { exact: true })
    .waitFor({ state: 'detached' })
  await until(
    () =>
      page.evaluate(async () => {
        const root = await navigator.storage.getDirectory()
        const folder = await root.getDirectoryHandle('templates')
        return (await Array.fromAsync(folder.keys())).filter((file) =>
          file.endsWith('.json')
        ).length
      }),
    (saved) => saved === 1,
    'the deleted template is gone from storage'
  )

  await page.reload()
  await templates(page).getByText('Intro', { exact: true }).waitFor()
  expect(await templates(page).getByRole('listitem').count()).toBe(1)
})

const saveTemplate = async (page: Page) => {
  const source = await editorWithClips(page)
  const name = `Template · ${source.name}`
  await page.getByRole('button', { name: 'Save as template' }).click()
  await page.getByText(`Saved as “${name}”`).waitFor()
  await goHome(page)
  return { source, name }
}

const useTemplate = async (page: Page, name: string, file: string) => {
  await choose(
    page,
    () => page.getByRole('button', { name: `Use ${name}` }).click(),
    [`${media}/${file}`]
  )
  await page.waitForURL(/\/template\//)
  await page.getByRole('heading', { name }).waitFor()
}

flow('templates: fill a template to create a project', async (page) => {
  const template = await saveTemplate(page)
  await useTemplate(page, template.name, 'trimo-e2e-b.mp4')
  await page.getByText(/fill the slots in order/).waitFor()

  await choose(
    page,
    () => page.getByRole('button', { name: /^Pick media for slot 2,/ }).click(),
    [`${media}/trimo-e2e-a.mp4`]
  )
  await page
    .getByRole('button', { name: /^Pick media for slot 2,/ })
    .and(page.locator('[aria-current="true"]'))
    .waitFor()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.waitForURL(/\/editor\//)

  const source = template.source
  await expectProject(
    page,
    (p) =>
      p.name === template.name &&
      p.clips.length === 2 &&
      p.clips.every(
        (clip, index) =>
          clip.assetId !== source.clips[index]?.assetId &&
          clip.outUs - clip.inUs ===
            (source.clips[index]?.outUs ?? 0) - (source.clips[index]?.inUs ?? 0)
      ),
    'the new project has the template timeline with the picked media'
  )
  const created = await project(page)
  expect(created.id).not.toBe(source.id)
  expect(
    created.clips.map((clip) => created.assets[clip.assetId]?.kind)
  ).toEqual(['video', 'video'])
})
