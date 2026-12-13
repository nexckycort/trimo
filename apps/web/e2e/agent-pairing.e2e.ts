import { expect } from 'bun:test'
import { flow } from './support/app'
import { pairAgent, startMcp } from './support/mcp'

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
  'reconnecting removes files a closed dry run left behind',
  async (page) => {
    const mcp = startMcp()
    try {
      await pairAgent(page, mcp)
      await page.evaluate(async () => {
        const directory = await (
          await navigator.storage.getDirectory()
        ).getDirectoryHandle('agent-dry-run', { create: true })
        const file = await directory.getFileHandle('left.mp4', { create: true })
        const writable = await file.createWritable()
        await writable.write(new Uint8Array(16))
        await writable.close()
      })
      await page.reload()
      await page.getByText('Agent connected', { exact: true }).waitFor()
      expect(
        await page.evaluate(async () =>
          (await navigator.storage.getDirectory())
            .getDirectoryHandle('agent-dry-run')
            .then(
              () => true,
              () => false
            )
        )
      ).toBe(false)
    } finally {
      await mcp.stop()
    }
  }
)
