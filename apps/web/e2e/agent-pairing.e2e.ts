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
