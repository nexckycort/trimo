import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  media,
  openEditor,
  root,
  toolsHome,
  until,
} from './support/app'

const ANTON = `${root}/../mobile/modules/trimo-engine/fonts/Anton-Regular.ttf`

const addText = async (page: Page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit', exact: true }).waitFor()
  await tools.getByRole('button', { name: 'Text', exact: true }).click()
  await tools.getByRole('button', { name: 'Add text' }).click()
}

const storedFonts = (page: Page) =>
  page.evaluate(async () => {
    const folder = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle('fonts', { create: true })
    const names: string[] = []
    for await (const name of folder.keys()) names.push(name)
    return names.sort()
  })

flow('fonts are searched, starred, imported and removed', async (page) => {
  await addText(page)
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await tools.getByRole('button', { name: 'Font', exact: true }).click()

  await inspector.getByRole('searchbox', { name: 'Search fonts' }).fill('pacif')
  await inspector.getByRole('button', { name: 'Pacifico', exact: true }).click()
  await expectProject(
    page,
    (current) => current.texts[0]?.font === 'Pacifico-Regular',
    'choose a font from the search'
  )
  await inspector
    .getByRole('button', { name: 'Add Pacifico to favorites' })
    .click()
  await inspector.getByRole('searchbox', { name: 'Search fonts' }).fill('')
  await inspector.getByRole('radio', { name: 'Favorites' }).click()
  await inspector
    .getByRole('button', { name: 'Remove Pacifico from favorites' })
    .waitFor()

  await inspector.getByRole('radio', { name: 'My fonts' }).click()
  const importFont = () =>
    inspector.getByRole('button', { name: 'Import font' }).click()
  await choose(page, importFont, ANTON)
  await page.getByText(/was added to My fonts/).waitFor()
  await expectProject(
    page,
    (current) => {
      const font = current.texts[0]?.font ?? ''
      return font.startsWith('imported-') && current.fonts?.[font]
    },
    'an imported font is applied and saved in the project'
  )

  await choose(page, importFont, ANTON)
  await page.getByText(/is already in My fonts/).waitFor()
  await choose(page, importFont, {
    name: 'broken.ttf',
    mimeType: 'font/ttf',
    buffer: Buffer.from('not a font at all, sorry'),
  })
  await page.getByText(/isn’t a valid TTF or OTF font/).waitFor()
  const imported = await storedFonts(page)
  if (imported.length !== 2)
    throw new Error(`Expected a font and its library: ${imported.join()}`)

  await until(
    () =>
      page.evaluate(async () => {
        const id = window.trimo.editorStore.state.history.present.id
        const saved = await window.trimo.loadProject(id)
        return saved._tag === 'Ok' ? saved.project.texts[0]?.font : null
      }),
    (font) => font?.startsWith('imported-'),
    'the imported font is saved'
  )
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
  await expectProject(
    page,
    (current) => current.texts[0]?.font.startsWith('imported-'),
    'the imported font survives a reload'
  )
  await page.evaluate(() => {
    const text = window.trimo.editorStore.state.history.present.texts[0]!
    window.trimo.select({ scope: 'text', id: text.id })
  })
  const mine = inspector.getByRole('radio', { name: 'My fonts' })
  if (!(await mine.isVisible()))
    await tools.getByRole('button', { name: 'Font', exact: true }).click()
  await mine.click()
  await inspector
    .getByRole('button', { name: /^Remove .* from My fonts$/ })
    .click()
  await inspector
    .getByRole('button', { name: /^Remove .* from My fonts$/ })
    .waitFor({ state: 'detached' })
  const kept = await storedFonts(page)
  if (kept.length !== 2)
    throw new Error(`A font in use must keep its file: ${kept.join()}`)
  await toolsHome(page)
})
