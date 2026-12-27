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

const proxies = (page: Page) =>
  page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const dir = await root.getDirectoryHandle('proxies', { create: true })
    return (await Array.fromAsync(dir.keys())).sort((a, b) =>
      a.localeCompare(b)
    )
  })

flow(
  'proxies over the budget are evicted, except the last used project',
  async (page) => {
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
    expect(await proxies(page)).toEqual(
      [...own, 'stale.mp4'].sort((a, b) => a.localeCompare(b))
    )

    await openApp(page)
    await page.evaluate(() => window.trimo.trimProxies(1))
    expect(await proxies(page)).toEqual(own)
  }
)
