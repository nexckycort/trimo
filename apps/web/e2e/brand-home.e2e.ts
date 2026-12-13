import { expect } from 'bun:test'
import { flow, openApp, until } from './support/app'

flow('brand kits can be managed from the home screen', async (page) => {
  await openApp(page)
  await page.getByRole('button', { name: 'Brand kit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Brand kit' })
  const kits = dialog.getByRole('combobox', { name: 'My brand kits' })
  const names = (list: typeof kits) => list.locator('option').allTextContents()
  await until(
    () => names(kits),
    (value) => value.join() === 'My brand',
    'the default kit is listed'
  )

  await dialog.getByRole('textbox', { name: 'Kit name' }).fill('Studio')
  await dialog.getByRole('button', { name: 'New kit' }).click()
  await until(
    () => names(kits),
    (value) => value.join() === 'My brand,Studio',
    'the new kit is listed'
  )
  await dialog.getByRole('button', { name: 'Add color' }).click()
  await dialog
    .getByText('Save your brand colors to find them first in the editor.')
    .waitFor({ state: 'detached' })
  await dialog.getByRole('textbox', { name: /^Rename #/ }).waitFor()
  expect(await dialog.getByRole('button', { name: 'Apply' }).count()).toBe(0)

  await page.reload()
  await page.getByRole('button', { name: 'Brand kit' }).click()
  const reopened = page.getByRole('dialog', { name: 'Brand kit' })
  await until(
    () => names(reopened.getByRole('combobox', { name: 'My brand kits' })),
    (value) => value.join() === 'My brand,Studio',
    'the kits survive a reload'
  )
})
