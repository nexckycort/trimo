import {
  chooseAdded,
  expectProject,
  flow,
  media,
  movePlayhead,
  openEditor,
  until,
} from './support/app'

flow('undo and redo name the change in a toast', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await page
    .getByRole('region', { name: 'Tools' })
    .getByRole('button', { name: 'Edit', exact: true })
    .click()
  await movePlayhead(page, 1_000_000)
  await page.keyboard.press('s')
  await expectProject(page, (p) => p.clips.length === 2, 'split')

  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await page.getByText('Undo: Split').waitFor()
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await page.getByText('Redo: Split').waitFor()

  await page.keyboard.press('Control+z')
  await expectProject(page, (p) => p.clips.length === 1, 'the Undo shortcut')
  await until(
    () => page.getByText('Undo: Split').count(),
    (count) => count === 2,
    'the shortcut toasts too'
  )
  await page.keyboard.press('Control+Shift+z')
  await until(
    () => page.getByText('Redo: Split').count(),
    (count) => count === 2,
    'the Redo shortcut toasts too'
  )
})
