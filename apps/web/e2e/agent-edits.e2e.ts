import { expect } from 'bun:test'
import { expectProject, flow, media } from './support/app'
import { pairAgent, startMcp } from './support/mcp'

flow(
  'an older agent edit reverts on its own and keeps later user edits',
  async (page) => {
    const mcp = startMcp()
    try {
      await pairAgent(page, mcp)
      await mcp.tool('create_project', { name: 'Agent edits' })
      await page.waitForURL(/\/editor\//)
      await mcp.tool('import_media', { paths: [`${media}/trimo-e2e-a.mp4`] })
      await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')

      const first = await mcp.tool('apply_edits', {
        edits: [
          {
            op: 'add_text',
            id: 'agent-title',
            text: 'Agent title',
            startUs: 0,
            endUs: '1s',
          },
        ],
      })
      expect(first.value.touchedIds).toEqual(['agent-title'])
      expect(
        await page.evaluate(
          () => window.trimo.editorStore.state.agentTouchedIds
        )
      ).toEqual(['agent-title'])
      await mcp.tool('apply_edits', {
        edits: [
          {
            op: 'add_text',
            id: 'second-title',
            text: 'Second title',
            startUs: 0,
            endUs: '1s',
          },
        ],
      })
      await page.evaluate(() =>
        window.trimo.edit((project) => ({ ...project, name: 'User rename' }))
      )
      expect(
        await page.evaluate(
          () => window.trimo.editorStore.state.agentTouchedIds
        )
      ).toEqual([])

      await page.getByRole('button', { name: 'Agent edits' }).click()
      const items = page.getByRole('menuitem', { name: /^1 edit/ })
      expect(await items.count()).toBe(3)
      await items.nth(1).click()
      await expectProject(
        page,
        (p) =>
          p.texts.map((text) => text.id).join() === 'second-title' &&
          p.name === 'User rename',
        'reverted only the first agent edit'
      )
    } finally {
      await mcp.stop()
    }
  }
)
