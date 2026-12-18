import { expect } from 'bun:test'
import { decodeChapters } from '@trimo/core'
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

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })

const addChapter = async (page: Page, title: string, time: string) => {
  await button(page, 'Add chapter').click()
  await page.getByLabel('Chapter title').fill(title)
  await page.getByLabel('Chapter time').fill(time)
  await button(page, 'Save').click()
  await button(page, `Go to ${title}`).waitFor()
}

const setup = async (page: Page) => {
  await openEditor(page)
  await chooseAdded(page, () => button(page, 'Add media').click(), [
    `${media}/trimo-e2e-a.mp4`,
    `${media}/trimo-e2e-b.mp4`,
  ])
  await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
  await page.evaluate(() =>
    window.trimo.edit((current) => ({
      ...current,
      clips: Array.from({ length: 4 }, () =>
        current.clips.map((clip) => ({ ...clip, id: crypto.randomUUID() }))
      ).flat(),
    }))
  )
  await button(page, 'Chapters').click()
  await addChapter(page, 'Intro', '00:00.000')
  return project(page)
}

const stored = async (page: Page, id: string) => {
  const text = await page.evaluate(async (projectId) => {
    const root = await navigator.storage.getDirectory()
    const projects = await root.getDirectoryHandle('projects')
    const file = await projects.getFileHandle(`${projectId}.chapters`)
    return (await file.getFile()).text()
  }, id)
  return decodeChapters(text)
}

const reloadChapters = async (page: Page, id: string) => {
  await until(
    () =>
      page.evaluate(async (projectId) => {
        const loaded = await window.trimo
          .loadProject(projectId)
          .catch(() => null)
        const view = await window.trimo.savedView(projectId).catch(() => null)
        return (
          loaded?._tag === 'Ok' &&
          loaded.project.clips.length === 8 &&
          view?.panelId === 'chapters'
        )
      }, id),
    Boolean,
    'the clips and open Chapters panel are saved'
  )
  await page.reload()
}

flow('chapters jump, survive reload, rename and delete', async (page) => {
  const original = await setup(page)
  expect(await button(page, 'Copy YouTube text').isDisabled()).toBe(true)
  await page.getByText('YouTube needs at least 3 chapters.').waitFor()
  await addChapter(page, 'First take', '00:12.000')
  await button(page, 'Go to First take').click()
  await until(
    () => page.evaluate(() => window.trimo.playheadUs()),
    (timeUs) => timeUs === 12_000_000,
    'jumped to exactly 12 seconds'
  )
  await until(
    () => stored(page, original.id),
    (chapters) => chapters?.length === 2,
    'both chapters are saved'
  )
  await reloadChapters(page, original.id)
  await button(page, 'Go to Intro').waitFor()
  await button(page, 'Go to First take').waitFor()
  await button(page, 'Edit First take').click()
  await page.getByLabel('Chapter title').fill('Arrival')
  await button(page, 'Save').click()
  await button(page, 'Delete Arrival').click()
  await page
    .getByRole('alertdialog', { name: 'Delete chapter?' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click()
  await button(page, 'Go to Arrival').waitFor({ state: 'detached' })
  expect(await stored(page, original.id)).toMatchObject([{ title: 'Intro' }])
})

flow(
  'chapters copy for YouTube and download with milliseconds',
  async (page) => {
    await setup(page)
    await addChapter(page, 'First take', '00:12.000')
    await addChapter(page, 'Ending', '00:22.000')
    await page.getByText('Ready to paste into the video description.').waitFor()
    await button(page, 'Copy YouTube text').click()
    await page
      .getByText('Copied. Paste it into the video description.')
      .waitFor()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      '00:00 Intro\n00:12 First take\n00:22 Ending'
    )
    const download = page.waitForEvent('download')
    await button(page, 'Download .txt').click()
    const file = await download
    expect(file.suggestedFilename()).toEndWith('-chapters.txt')
    expect(await Bun.file(await file.path()).text()).toBe(
      '00:00.000 Intro\n00:12.000 First take\n00:22.000 Ending\n'
    )
  },
  { context: { permissions: ['clipboard-read', 'clipboard-write'] } }
)

flow('duplicating a project copies its chapters', async (page) => {
  const original = await setup(page)
  await until(
    () =>
      page.evaluate(async (id) => {
        const loaded = await window.trimo.loadProject(id).catch(() => null)
        return loaded?._tag === 'Ok' && loaded.project.clips.length === 8
      }, original.id),
    Boolean,
    'the clips are saved'
  )
  await page.getByRole('link', { name: 'Back to my videos' }).click()
  await button(page, `More options for ${original.name}`).click()
  await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  await page
    .locator(`a[href^="/editor/"]:not([href="/editor/${original.id}"])`)
    .click()
  await expectProject(
    page,
    (copy) => copy.id !== original.id && copy.clips.length === 8,
    'the copy has all eight clips'
  )
  await button(page, 'Chapters').click()
  await button(page, 'Go to Intro').waitFor()
})

flow('damaged chapters are backed up and reset', async (page) => {
  const original = await setup(page)
  await page.evaluate(async (id) => {
    const root = await navigator.storage.getDirectory()
    const projects = await root.getDirectoryHandle('projects')
    const file = await projects.getFileHandle(`${id}.chapters`)
    const writer = await file.createWritable()
    await writer.write('{')
    await writer.close()
  }, original.id)
  await reloadChapters(page, original.id)
  await page
    .getByText(
      'The saved chapters were damaged and were reset. A backup was kept.'
    )
    .waitFor()
  await page
    .getByText('Scrub to a moment in your video, then add a chapter.')
    .waitFor()
  expect(await stored(page, original.id)).toEqual([])
  const backup = await page.evaluate(async (id) => {
    const root = await navigator.storage.getDirectory()
    const projects = await root.getDirectoryHandle('projects')
    const file = await projects.getFileHandle(`${id}.chapters.backup`)
    return (await file.getFile()).text()
  }, original.id)
  expect(backup).toBe('{')
})
