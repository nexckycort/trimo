import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  openEditorWith,
  expectProject,
  flow,
  media,
  openApp,
  project,
  until,
} from './support/app'

const filesIn = (page: Page, name: string) =>
  page.evaluate(async (dirName) => {
    const root = await navigator.storage.getDirectory()
    const dir = await root.getDirectoryHandle(dirName, { create: true })
    return (await Array.fromAsync(dir.keys())).sort((a, b) =>
      a.localeCompare(b)
    )
  }, name)

const proxies = (page: Page) => filesIn(page, 'proxies')

const importSavedVideo = async (page: Page) => {
  await openEditorWith(page, [`${media}/trimo-e2e-a.mp4`])
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await until(
    () =>
      page.evaluate(
        () => Object.keys(window.trimo.mediaStore.state.proxies).length
      ),
    (count) => count === 1,
    'the proxy is ready'
  )
  const { id } = await project(page)
  await until(
    () =>
      page.evaluate(async (projectId) => {
        const saved = await window.trimo.loadProject(projectId)
        return saved?._tag === 'Ok'
          ? Object.keys(saved.project.assets).length
          : 0
      }, id),
    (count) => count === 1,
    'the project is saved with its video'
  )
}

const deleteVideo = async (page: Page, name: string) => {
  await page
    .getByRole('button', { name: `More options for ${name}`, exact: true })
    .click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete' })
    .click()
  await page
    .getByRole('link', { name: `Open ${name}`, exact: true })
    .waitFor({ state: 'detached' })
  await until(
    () =>
      page.evaluate(async () => (await navigator.locks.query()).held?.length),
    (held) => !held,
    'the project is deleted with its media'
  )
}

flow(
  'proxies over the budget are evicted, except the last used project',
  async (page) => {
    await importSavedVideo(page)
    const own = await proxies(page)
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory()
      const dir = await root.getDirectoryHandle('proxies')
      const file = await dir.getFileHandle('stale.mp4', { create: true })
      const writable = await file.createWritable()
      await writable.write('stale')
      await writable.close()
    })

    await page.evaluate(() => window.trimo.trimProxies(1))
    expect(await proxies(page)).toEqual(
      [...own, 'stale.mp4'].sort((a, b) => a.localeCompare(b))
    )

    await openApp(page)
    await page.evaluate(() => window.trimo.trimProxies(1))
    expect(await proxies(page)).toEqual(own)
  }
)

flow(
  'deleting a video deletes its media only when no copy uses it',
  async (page) => {
    await importSavedVideo(page)
    const { name } = await project(page)
    const stored = await filesIn(page, 'media')
    const own = await proxies(page)
    expect(stored).toHaveLength(1)

    await page.getByRole('link', { name: 'Back to my videos' }).click()
    await page
      .getByRole('button', { name: `More options for ${name}`, exact: true })
      .click()
    await page.getByRole('menuitem', { name: 'Duplicate' }).click()
    await page
      .getByRole('link', { name: `Open ${name} (copy)`, exact: true })
      .waitFor()

    await deleteVideo(page, name)
    expect(await filesIn(page, 'media')).toEqual(stored)
    expect(await proxies(page)).toEqual(own)

    await deleteVideo(page, `${name} (copy)`)
    expect(await filesIn(page, 'media')).toEqual([])
    expect(await proxies(page)).toEqual([])
  }
)
