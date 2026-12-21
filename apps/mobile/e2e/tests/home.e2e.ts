import { test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { createProject, freshApp, SEEDED } from './support/app.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
})

test('a new install opens on the empty Videos tab', async ({ screen }) => {
  await expect(
    screen.getByRole('heading', 'Create your first video')
  ).toBeVisible()
  await expect(screen.getByRole('tab', 'Videos')).toBeSelected()
  await expect(screen.getByRole('button', 'New project')).toBeVisible()
  await expect(screen.getByTestId('home-hero')).toBeHidden()
})

test('the last project is the cover of the home and opens from it', async ({
  screen,
}) => {
  await expect(screen.getByText('Recents')).toBeHidden()
  await createProject(screen)
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByTestId('home-hero')).toBeVisible()
  await expect(screen.getByText('00:08')).toBeVisible()
  await expect(screen.getByText('Recents')).toBeHidden()
  await screen.getByTestId('home-hero').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:08$/, {
    timeout: 30_000,
  })
})

test('videos can be renamed, searched, sorted and deleted', async ({
  screen,
}) => {
  await createProject(screen, [SEEDED.a])
  await screen.getByRole('button', 'Close').tap()
  await rename(screen, 'Alpine lake')
  await createProject(screen, [SEEDED.b])
  await screen.getByRole('button', 'Close').tap()
  await rename(screen, 'Zebra crossing')

  await expectOrder(screen, 'Zebra crossing', 'Alpine lake')
  await expect(screen.getByText('Recents')).toBeVisible()
  await screen.getByRole('button', 'See all').tap()
  await expect(screen.getByRole('heading', 'My videos')).toBeVisible()
  await screen.getByRole('button', 'Sort videos').tap()
  await screen.getByRole('menuitem', 'Name').tap()
  await expectOrder(screen, 'Alpine lake', 'Zebra crossing')
  await screen.getByRole('button', 'Sort videos').tap()
  await screen.getByRole('menuitem', 'Most recent').tap()

  await screen.getByLabel('Search videos').fill('zebra')
  await expect(screen.getByRole('button', 'Zebra crossing')).toBeVisible()
  await expect(screen.getByRole('button', 'Alpine lake')).toBeHidden()
  await screen.getByLabel('Search videos').fill('nothing here')
  await expect(screen.getByText('No videos match “nothing here”')).toBeVisible()
  await screen.getByLabel('Search videos').clear()

  await screen.getByRole('button', 'More options for Zebra crossing').tap()
  await screen.getByRole('menuitem', 'Delete').tap()
  await screen.getByRole('button', 'Delete').tap()
  await expect(screen.getByRole('button', 'Zebra crossing')).toBeHidden()
  await expect(screen.getByRole('button', 'Alpine lake')).toBeVisible()
  await screen.getByRole('button', 'Back').tap()
  await expect(screen.getByTestId('home-hero')).toBeVisible()
  await expect(screen.getByText('Recents')).toBeHidden()
})

test('a project can be duplicated and the copy opens with the same timeline', async ({
  screen,
}) => {
  await createProject(screen)
  await screen.getByRole('button', 'Close').tap()
  await rename(screen, 'Alpine lake')

  await screen.getByRole('button', ORIGINAL_OPTIONS).tap()
  await screen.getByRole('menuitem', 'Duplicate').tap()

  await expect(screen.getByRole('button', 'Alpine lake (copy)')).toBeVisible()
  await expect(screen.getByRole('button', ORIGINAL)).toBeVisible()
  await expectOrder(screen, 'Alpine lake (copy)', ORIGINAL)

  await screen.getByRole('button', 'Alpine lake (copy)').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:08$/)
  await screen.getByRole('button', 'Close').tap()

  await screen.getByRole('button', ORIGINAL_OPTIONS).tap()
  await screen.getByRole('menuitem', 'Delete').tap()
  await screen.getByRole('button', 'Delete').tap()
  await expect(screen.getByRole('button', 'Alpine lake (copy)')).toBeVisible()
  await screen.getByRole('button', 'Alpine lake (copy)').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:08$/, {
    timeout: 30_000,
  })
})

test('two projects made on the same day get different names', async ({
  screen,
}) => {
  await createProject(screen, [SEEDED.a])
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByRole('button', DATED)).toBeVisible()
  await createProject(screen, [SEEDED.b])
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByRole('button', SECOND_DATED)).toBeVisible()
  await expect(screen.getByRole('button', DATED)).toBeVisible()
})

test('saving a project as a template from its menu is confirmed', async ({
  screen,
}) => {
  await createProject(screen, [SEEDED.a])
  await screen.getByRole('button', 'Close').tap()
  await rename(screen, 'Alpine lake')
  await screen.getByRole('button', ORIGINAL_OPTIONS).tap()
  await screen.getByRole('menuitem', 'Save as template').tap()
  await expect(
    screen.getByText('Saved as “Template · Alpine lake”')
  ).toBeVisible()
})

const DATED = /^\d+\/\d+\/\d+$/

const SECOND_DATED = /^\d+\/\d+\/\d+ \(2\)$/

const ORIGINAL = /^Alpine lake$/

const ORIGINAL_OPTIONS = /^More options for Alpine lake$/

const rename = async (screen: Screen, name: string) => {
  await screen.getByRole('button', /^More options for \d/).tap()
  await screen.getByRole('menuitem', 'Rename').tap()
  await screen.getByRole('textbox', 'Name').fill(name)
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('button', name)).toBeVisible()
}

const expectOrder = async (
  screen: Screen,
  first: string | RegExp,
  second: string | RegExp
) => {
  const a = await screen.getByRole('button', first).boundingBox()
  const b = await screen.getByRole('button', second).boundingBox()
  expect(a && b && (a.y < b.y || (a.y === b.y && a.x < b.x))).toBe(true)
}
