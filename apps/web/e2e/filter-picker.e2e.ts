import { expect } from 'bun:test'
import type { Locator, Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  media,
  movePlayhead,
  openEditorWith,
  toolsHome,
  openEditor,
  until,
} from './support/app'

const tile = (inspector: Locator, name: string) =>
  inspector.locator('[data-slot=option-grid] > div', {
    has: inspector.page().getByRole('radio', { name, exact: true }),
  })

const checked = (item: Locator, what: string) =>
  until(
    () => item.getAttribute('aria-checked'),
    (value) => value === 'true',
    what
  )

const focused = (item: Locator, what: string) =>
  until(
    () => item.evaluate((element) => element === document.activeElement),
    Boolean,
    what
  )

const openClipFilters = async (page: Page) => {
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Filters' }).click()
  await tools.getByRole('button', { name: 'Clip filter' }).click()
}

flow(
  'filter picker browses categories, keeps favorites and searches',
  async (page) => {
    await openEditor(page)
    const inspector = page.getByRole('complementary', { name: 'Inspector' })
    const tab = (name: string) =>
      inspector.getByRole('radio', { name, exact: true })
    const filter = (name: string) =>
      inspector
        .getByRole('radiogroup', { name: 'Filters', exact: true })
        .getByRole('radio', { name, exact: true })

    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    await openClipFilters(page)

    await checked(tab('Featured'), 'opens on the Featured tab')
    await filter('Golden night').waitFor()
    expect(await filter('B&W').count()).toBe(0)

    await tab('Classic').click()
    await filter('B&W').waitFor()
    await filter('Sepia').waitFor()
    expect(await filter('Vivid').count()).toBe(0)

    await tab('Color').click()
    await filter('Vivid').waitFor()
    expect(await filter('Sepia').count()).toBe(0)

    await tab('Favorites').click()
    await inspector
      .getByText('Tap a filter’s bookmark to save it here')
      .waitFor()

    await tab('Color').click()
    await tile(inspector, 'Vivid')
      .getByRole('button', { name: 'Add to favorites' })
      .click()
    await tile(inspector, 'Vivid')
      .getByRole('button', { name: 'Remove from favorites' })
      .waitFor()

    await tab('Classic').click()
    await tile(inspector, 'Sepia')
      .getByRole('button', { name: 'Add to favorites' })
      .click()

    await page.reload()
    await page.waitForFunction(() => 'trimo' in window)
    await expectProject(page, (p) => p.clips.length === 1, 'the clip is back')
    await page.getByRole('region', { name: 'Timeline' }).waitFor()
    await tab('Favorites').click()
    await filter('Vivid').waitFor()
    await filter('Sepia').waitFor()
    expect(await filter('B&W').count()).toBe(0)

    await filter('Vivid').click()
    await expectProject(
      page,
      (p) => p.clips[0]?.filter === 'vivid',
      'choosing from Favorites applies the filter'
    )

    await tab('Search filters').click()
    const search = inspector.getByRole('searchbox', { name: 'Search filters' })
    await focused(search, 'the search field takes focus')
    await search.fill('SEP')
    await filter('Sepia').waitFor()
    await until(
      () => filter('Vivid').count(),
      (count) => count === 0,
      'the search narrows the grid'
    )
    expect(await inspector.getByRole('radio', { name: 'None' }).count()).toBe(0)

    await search.fill('zzz')
    await inspector.getByText('No filter matches').waitFor()

    await tab('Search filters').focus()
    await page.keyboard.press('ArrowRight')
    await focused(tab('Favorites'), 'ArrowRight moves to Favorites')
    await page.keyboard.press('ArrowRight')
    await focused(tab('Featured'), 'ArrowRight moves to Featured')
    await page.keyboard.press('ArrowRight')
    await focused(tab('Cinema'), 'the arrows reach Cinema')
    await page.keyboard.press('Space')
    await checked(tab('Cinema'), 'Space picks Cinema')
    await filter('Teal & orange').waitFor()
  }
)

flow('split a timeline filter and undo the cut', async (page) => {
  await openEditorWith(page, `${media}/trimo-e2e-a.mp4`)
  await toolsHome(page)
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Filters', exact: true }).click()
  await tools.getByRole('button', { name: 'Add filter' }).click()
  await expectProject(
    page,
    (p) => p.filters?.length === 1,
    'added a timeline filter'
  )
  await movePlayhead(page, 1500000)
  await tools.getByRole('button', { name: 'Split', exact: true }).click()
  await expectProject(
    page,
    (p) =>
      p.filters?.length === 2 &&
      p.filters[0]?.endUs === 1500000 &&
      p.filters[1]?.startUs === 1500000,
    'split at the playhead'
  )
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.filters?.length === 1 && p.filters[0]?.endUs === 3000000,
    'restored original duration'
  )
})
