import { expect } from 'bun:test'
import { decodeStoryboard } from '@trimo/core'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  history,
  media,
  movePlayhead,
  openEditor,
  project,
  toolsHome,
  until,
} from './support/app'

const openBoard = async (page: Page) => {
  const panel = page.getByRole('complementary', { name: 'Inspector' })
  await panel.waitFor()
  if (
    !(await panel
      .getByRole('heading', { name: 'Storyboard', level: 2 })
      .isVisible())
  )
    await page.getByRole('button', { name: 'Storyboard', exact: true }).click()
  return panel
}

const addShot = async (
  page: Page,
  title: string,
  status: 'planned' | 'filmed' = 'planned'
) => {
  const panel = page.getByRole('complementary', { name: 'Inspector' })
  await panel.getByRole('button', { name: 'New shot' }).click()
  await panel.getByLabel('Shot title').fill(title)
  await panel.getByLabel('Status', { exact: true }).selectOption(status)
  await panel.getByRole('button', { name: 'Save', exact: true }).click()
  await panel.getByRole('heading', { name: title }).waitFor()
}

const savedBoard = (page: Page, id: string) =>
  page.evaluate(async (projectId) => {
    const read = async () => {
      const root = await navigator.storage.getDirectory()
      const folder = await root.getDirectoryHandle('projects')
      const handle = await folder.getFileHandle(projectId + '.storyboard')
      return (await handle.getFile()).text()
    }
    return read().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotFoundError')
        return null
      if (error instanceof DOMException && error.name === 'NotReadableError')
        return undefined
      throw error
    })
  }, id)

const expectSavedShots = (page: Page, id: string, titles: string[]) =>
  until(
    () => savedBoard(page, id),
    (text) => {
      if (!text) return false
      const board = decodeStoryboard(text)
      return (
        board._tag === 'Ok' &&
        Bun.deepEquals(
          board.shots.map((shot) => shot.title),
          titles
        )
      )
    },
    'saved storyboard shots in order: ' + titles.join(', ')
  )

const expectSavedProject = async (page: Page) => {
  const current = await project(page)
  await until(
    () =>
      page.evaluate(async (id) => {
        const loaded = await window.trimo.loadProject(id).catch(() => null)
        return loaded?._tag === 'Ok' ? loaded.project : null
      }, current.id),
    (saved) =>
      saved?.id === current.id &&
      Bun.deepEquals(saved.clips, current.clips) &&
      Bun.deepEquals(saved.assets, current.assets) &&
      Bun.deepEquals(saved.markers, current.markers),
    'project file matches the clips, assets and markers in the editor'
  )
}

flow(
  'storyboard plans shots, persists order, and adds timeline cues in one undo step',
  async (page) => {
    await openEditor(page)
    const panel = await openBoard(page)
    await panel.getByRole('button', { name: 'New shot' }).click()
    await panel.getByLabel('Shot title').fill('Arrival')
    await panel.getByLabel('Shot notes').fill('Wide shot from the dock')
    await panel.getByLabel('Timeline cue (seconds)').fill('0.5')
    await panel.getByRole('button', { name: 'Save', exact: true }).click()
    expect(
      await panel
        .getByRole('button', { name: 'Copy cues to timeline' })
        .isDisabled()
    ).toBe(true)

    const id = (await project(page)).id
    await expectSavedShots(page, id, ['Arrival'])
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      [media + '/trimo-e2e-logo.png']
    )
    await expectProject(page, (p) => p.clips.length === 1, 'image on the track')
    await toolsHome(page)
    await openBoard(page)

    await movePlayhead(page, 1_500_000)
    await panel.getByRole('button', { name: 'New shot' }).click()
    await panel.getByLabel('Shot title').fill('Close-up')
    await panel.getByLabel('Status', { exact: true }).selectOption('filmed')
    await panel.getByRole('button', { name: 'Use playhead' }).click()
    expect(await panel.getByLabel('Timeline cue (seconds)').inputValue()).toBe(
      '1.5'
    )
    await panel.getByRole('button', { name: 'Save', exact: true }).click()

    await panel.getByRole('button', { name: 'Move up: Close-up' }).click()
    expect(
      await panel.getByRole('heading', { level: 3 }).allTextContents()
    ).toEqual(['Close-up', 'Arrival'])
    await panel.getByLabel('Filter shots').selectOption('filmed')
    expect(
      await panel.getByRole('heading', { level: 3 }).allTextContents()
    ).toEqual(['Close-up'])

    const before = await history(page)
    await panel.getByRole('button', { name: 'Copy cues to timeline' }).click()
    await expectProject(
      page,
      (p) =>
        p.markers.map((marker) => marker.timeUs).join() === '500000,1500000',
      'both cues on the timeline, independent of the filter'
    )
    await panel.getByRole('button', { name: 'Copy cues to timeline' }).click()
    expect((await history(page)).steps).toBe(before.steps + 1)

    await movePlayhead(page, 0)
    expect(await page.evaluate(() => window.trimo.playheadUs())).toBe(0)
    await panel.getByRole('button', { name: /Go to cue: Close-up/ }).click()
    await until(
      () => page.evaluate(() => window.trimo.playheadUs()),
      (us) => us === 1_500_000,
      'playhead at the second cue'
    )
    await expectSavedProject(page)
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expectProject(
      page,
      (p) => p.markers.length === 0,
      'markers restored in one undo'
    )

    await expectSavedProject(page)
    await expectSavedShots(page, id, ['Close-up', 'Arrival'])
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForFunction(() => 'trimo' in window)
    await expectProject(
      page,
      (current) =>
        current.id === id &&
        current.clips.length === 1 &&
        current.markers.length === 0,
      'project reopened'
    )
    await openBoard(page)
    await panel
      .getByRole('heading', { name: 'Arrival' })
      .waitFor({ timeout: 10_000 })
    expect(
      await panel.getByRole('heading', { level: 3 }).allTextContents()
    ).toEqual(['Close-up', 'Arrival'])
    await panel.getByRole('button', { name: 'Delete: Arrival' }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Delete' })
      .click()
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
    await panel.getByRole('heading', { name: 'Close-up' }).waitFor()
    expect(
      await panel.getByRole('heading', { level: 3 }).allTextContents()
    ).toEqual(['Close-up'])
  }
)

flow(
  'storyboard moves between visible shots across a hidden shot',
  async (page) => {
    await openEditor(page)
    const panel = await openBoard(page)
    await addShot(page, 'First', 'filmed')
    await addShot(page, 'Middle')
    await addShot(page, 'Last', 'filmed')
    const filter = panel.getByLabel('Filter shots')
    await filter.selectOption('filmed')
    expect(
      await panel.getByRole('button', { name: 'Move up: First' }).isDisabled()
    ).toBe(true)
    expect(
      await panel.getByRole('button', { name: 'Move down: Last' }).isDisabled()
    ).toBe(true)
    await panel.getByRole('button', { name: 'Move up: Last' }).click()
    await filter.selectOption('all')
    expect(
      await panel.getByRole('heading', { level: 3 }).allTextContents()
    ).toEqual(['Last', 'First', 'Middle'])
  }
)

flow(
  'storyboard preserves corrupt data until reset is confirmed',
  async (page) => {
    await openEditor(page)
    const panel = await openBoard(page)
    const id = (await project(page)).id
    await addShot(page, 'Before damage')
    await expectSavedShots(page, id, ['Before damage'])
    await page.evaluate(async (projectId) => {
      const root = await navigator.storage.getDirectory()
      const folder = await root.getDirectoryHandle('projects')
      const file = await folder.getFileHandle(projectId + '.storyboard')
      const writer = await file.createWritable()
      await writer.write('{')
      await writer.close()
    }, id)
    await until(
      () => savedBoard(page, id),
      (text) => text === '{',
      'damaged storyboard saved'
    )
    await expectSavedProject(page)
    await page.reload()
    await openBoard(page)
    await panel
      .getByRole('alert')
      .filter({ hasText: /cannot be read/ })
      .waitFor()
    const reset = panel.getByRole('button', { name: 'Reset plan' })
    const dialog = page.getByRole('alertdialog')
    await reset.click()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await dialog.waitFor({ state: 'hidden' })
    await until(
      () => savedBoard(page, id),
      (text) => text === '{',
      'cancel kept the damaged storyboard'
    )
    await reset.click()
    await dialog.getByRole('button', { name: 'Reset plan' }).click()
    await expectSavedShots(page, id, [])
    await addShot(page, 'New start')
    await expectSavedShots(page, id, ['New start'])
    await expectSavedProject(page)
    await page.reload()
    await openBoard(page)
    await panel.getByRole('heading', { name: 'New start' }).waitFor()
  }
)

flow('storyboard is copied when duplicating a project', async (page) => {
  await openEditor(page)
  await openBoard(page)
  await addShot(page, 'Establishing shot')
  await addShot(page, 'Portrait', 'filmed')
  const original = await project(page)
  await expectSavedShots(page, original.id, ['Establishing shot', 'Portrait'])
  await page.getByRole('link', { name: 'Back to my videos' }).click()
  await page
    .getByRole('button', { name: 'More options for ' + original.name })
    .click()
  await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  await page
    .getByRole('link', { name: 'Open ' + original.name + ' (copy)' })
    .click()
  const panel = await openBoard(page)
  await panel.getByRole('heading', { name: 'Portrait' }).waitFor()
  expect(
    await panel.getByRole('heading', { level: 3 }).allTextContents()
  ).toEqual(['Establishing shot', 'Portrait'])
  const duplicate = await project(page)
  expect(duplicate.id).not.toBe(original.id)
  await until(
    () =>
      Promise.all([
        savedBoard(page, duplicate.id),
        savedBoard(page, original.id),
      ]),
    (boards) => boards[0] && boards[0] === boards[1],
    'the duplicate has the complete original board'
  )
})

flow('storyboard is removed when deleting a project', async (page) => {
  await openEditor(page)
  await openBoard(page)
  await addShot(page, 'Finale')
  const original = await project(page)
  await expectSavedShots(page, original.id, ['Finale'])
  await page.getByRole('link', { name: 'Back to my videos' }).click()
  await page
    .getByRole('button', { name: 'More options for ' + original.name })
    .click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete' })
    .click()
  await until(
    () => savedBoard(page, original.id),
    (text) => text === null,
    'project deletion removed the board'
  )
})

flow(
  'storyboard restores the last saved shots when a write fails',
  async (page) => {
    await openEditor(page)
    const panel = await openBoard(page)
    await addShot(page, 'Original')
    const id = (await project(page)).id
    await expectSavedShots(page, id, ['Original'])
    const lock = await page.evaluateHandle(async (projectId) => {
      const root = await navigator.storage.getDirectory()
      const folder = await root.getDirectoryHandle('projects')
      const file = await folder.getFileHandle(projectId + '.storyboard')
      const options = { mode: 'exclusive', keepExistingData: true } as const
      return file.createWritable(options)
    }, id)
    await panel.getByRole('button', { name: 'Edit: Original' }).click()
    await panel.getByLabel('Shot title').fill('Changed')
    await panel.getByRole('button', { name: 'Save', exact: true }).click()
    await panel
      .getByRole('alert')
      .filter({ hasText: /Could not save/ })
      .waitFor({ timeout: 5000 })
    expect(
      await panel.getByRole('heading', { level: 3 }).allTextContents()
    ).toEqual(['Original'])
    await lock.evaluate((writer) => writer.abort())
    await addShot(page, 'Retry')
    await expectSavedShots(page, id, ['Original', 'Retry'])
    expect(await panel.getByRole('alert').count()).toBe(0)
  }
)

flow(
  'storyboard warns about reload only while a save is pending',
  async (page) => {
    await openEditor(page)
    const panel = await openBoard(page)
    await panel.getByRole('button', { name: 'New shot' }).click()
    await panel.getByLabel('Shot title').fill('Opening')
    const warned = await panel
      .getByRole('button', { name: 'Save', exact: true })
      .evaluate((button: HTMLButtonElement) => {
        button.click()
        return !window.dispatchEvent(
          new Event('beforeunload', { cancelable: true })
        )
      })
    expect(warned).toBe(true)
    await expectSavedShots(page, (await project(page)).id, ['Opening'])
    await until(
      () =>
        page.evaluate(() =>
          window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
        ),
      Boolean,
      'reload allowed after saving'
    )
  }
)
