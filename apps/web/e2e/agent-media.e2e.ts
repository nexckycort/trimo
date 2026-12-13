import { expect } from 'bun:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Schema } from 'effect'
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

flow('an agent export refuses settings it cannot honor', async (page) => {
  const mcp = startMcp()
  const outputPath = join(tmpdir(), `trimo-agent-${crypto.randomUUID()}.mp4`)
  try {
    await pairAgent(page, mcp)
    await page.getByRole('checkbox', { name: 'Allow exports' }).check()
    await mcp.tool('create_project', { name: 'Export settings' })
    await page.waitForURL(/\/editor\//)
    await mcp.tool('import_media', { paths: [`${media}/trimo-e2e-a.mp4`] })
    await expect(
      mcp.tool('export_video', { outputPath, fps: 25 })
    ).rejects.toThrow('unsupported_export')
    await expect(
      mcp.tool('export_video', { outputPath, resolution: 2160 })
    ).rejects.toThrow('This project cannot export at 2160p')
    const clipId = Schema.decodeUnknownSync(
      Schema.Struct({
        project: Schema.Struct({
          clips: Schema.Tuple([Schema.Struct({ id: Schema.String })]),
        }),
      })
    )((await mcp.tool('get_state', { detail: 'summary' })).value).project
      .clips[0].id
    await mcp.tool('update_clip', { clipId, speed: 2 })
    await expect(
      mcp.tool('export_video', {
        outputPath: outputPath.replace('.mp4', '.m4a'),
        audioOnly: true,
      })
    ).rejects.toThrow('unsupported_export')
    expect(await Bun.file(outputPath).exists()).toBe(false)
    expect(await Bun.file(outputPath.replace('.mp4', '.m4a')).exists()).toBe(
      false
    )
  } finally {
    await mcp.stop()
  }
})
