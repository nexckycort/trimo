import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  media,
  openApp,
  openEditor,
  project,
  until,
} from './support/app'

const proxies = (page: Page) =>
  page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const dir = await root.getDirectoryHandle('proxies', { create: true })
    const names: string[] = []
    for await (const name of dir.keys()) names.push(name)
    return names.sort()
  })

flow(
  'proxies over the budget are evicted, except the last used project',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      [`${media}/trimo-e2e-a.mp4`]
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    await until(
      () =>
        page.evaluate(
          () => Object.keys(window.trimo.mediaStore.state.proxies).length
        ),
      (count) => count === 1,
      'the proxy is ready'
    )
    const id = (await project(page)).id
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
    expect(await proxies(page)).toEqual([...own, 'stale.mp4'].sort())

    await openApp(page)
    await page.evaluate(() => window.trimo.trimProxies(1))
    expect(await proxies(page)).toEqual(own)
  }
)
