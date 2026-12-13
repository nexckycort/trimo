import { expect } from 'bun:test'
import {
  expectProject,
  flow,
  holdMediaJobs,
  media,
  project,
} from './support/app'
import { pairAgent, startMcp } from './support/mcp'

flow(
  'undoing an agent import while it loads keeps its original',
  async (page) => {
    const mcp = startMcp()
    try {
      await pairAgent(page, mcp)
      await mcp.tool('create_project', { name: 'Undo import' })
      await page.waitForURL(/\/editor\//)
      const release = await holdMediaJobs(page)
      const imported = mcp.tool('import_media', {
        paths: [`${media}/trimo-e2e-a.mp4`],
        wait: 'proxies',
      })
      await expectProject(
        page,
        (current) => current.clips.length === 1,
        'committed the import'
      )
      await page.getByRole('button', { name: 'Undo', exact: true }).click()
      await expectProject(
        page,
        (current) => current.clips.length === 0,
        'undid the import'
      )
      await release()
      await imported
      await page.getByRole('button', { name: 'Redo', exact: true }).click()
      const uri = Object.values((await project(page)).assets)[0]?.uri
      if (!uri) throw new Error('The redo did not restore the asset')
      expect(
        await page.evaluate(async (path) => {
          const parts = path.split('/')
          const name = parts.pop() ?? ''
          const directory = await parts.reduce(
            async (parent, part) => (await parent).getDirectoryHandle(part),
            navigator.storage.getDirectory()
          )
          return (await directory.getFileHandle(name)).getFile().then(
            (file) => file.size > 0,
            () => false
          )
        }, uri)
      ).toBe(true)
    } finally {
      await mcp.stop()
    }
  }
)
