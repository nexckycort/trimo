import { expect } from 'bun:test'
import { flow, media } from './support/app'
import { pairAgent, startMcp } from './support/mcp'

declare global {
  interface Window {
    waitForDryRunProbe: () => Promise<void>
  }
}

flow('cancelling a second pairing keeps the active agent', async (page) => {
  const mcp = startMcp()
  try {
    const code = await pairAgent(page, mcp)
    await page.getByRole('button', { name: 'Connect agent' }).click()
    await page.getByRole('textbox', { name: 'Pairing code or link' }).fill(code)
    await page.getByRole('button', { name: 'Connect', exact: true }).click()
    const consent = page.getByRole('alertdialog')
    await consent.waitFor()
    await consent.getByRole('button', { name: 'Cancel' }).click()
    await consent.waitFor({ state: 'hidden' })
    await page.getByText('Agent connected', { exact: true }).waitFor()
    expect(
      await page.getByRole('checkbox', { name: 'Allow edits' }).isChecked()
    ).toBe(true)
    await page.getByRole('button', { name: 'Disconnect' }).waitFor()
    await mcp.tool('create_project', { name: 'Still connected' })
    await page.waitForURL(/\/editor\//)
  } finally {
    await mcp.stop()
  }
})

flow(
  'pairing in another tab sweeps stale uploads and keeps a live dry run',
  async (page) => {
    const mcp = startMcp()
    const otherMcp = startMcp()
    const staged = Promise.withResolvers<void>()
    const resume = Promise.withResolvers<void>()
    try {
      await pairAgent(page, mcp)
      await mcp.tool('create_project', { name: 'Dry run' })
      await page.waitForURL(/\/editor\//)
      await page.exposeFunction('waitForDryRunProbe', () => {
        staged.resolve()
        return resume.promise
      })
      await page.evaluate(async () => {
        const directory = await (
          await navigator.storage.getDirectory()
        ).getDirectoryHandle('agent-dry-run', { create: true })
        const stale = await directory.getDirectoryHandle('closed-tab', {
          create: true,
        })
        await stale.getFileHandle('left.mp4', { create: true })
        const prototype: {
          getFile: (this: FileSystemFileHandle) => Promise<File>
        } = FileSystemFileHandle.prototype
        const getFile = prototype.getFile
        prototype.getFile = async function () {
          if (this.name.endsWith('.mp4')) await window.waitForDryRunProbe()
          return getFile.call(this)
        }
      })
      const draft = mcp.tool('apply_edits', {
        dryRun: true,
        edits: [
          { op: 'add_clip', media: { path: `${media}/trimo-e2e-a.mp4` } },
        ],
      })
      await Promise.race([
        staged.promise,
        draft.then(() => {
          throw new Error(
            'Dry run finished before the staged file could be held'
          )
        }),
      ])
      const other = await page.context().newPage()
      await pairAgent(other, otherMcp)
      const remaining = await other.evaluate(async () => {
        const directory = await (
          await navigator.storage.getDirectory()
        ).getDirectoryHandle('agent-dry-run')
        return Array.fromAsync(directory.keys())
      })
      expect(remaining).toHaveLength(1)
      expect(remaining).not.toContain('closed-tab')
      resume.resolve()
      expect((await draft).value).toMatchObject({ dryRun: true, changed: true })
    } finally {
      resume.resolve()
      await otherMcp.stop()
      await mcp.stop()
    }
  }
)
