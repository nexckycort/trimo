import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  history,
  media,
  openApp,
  openEditor,
  project,
  until,
} from './support/app'
import { withoutPickers } from './support/export'

const importClips = async (page: Page) => {
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
  )
  await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
}

const timeline = (page: Page) =>
  project(page).then((current) =>
    current.clips.map((clip) => ({
      assetId: clip.assetId,
      inUs: clip.inUs,
      outUs: clip.outUs,
    }))
  )

const lengthUs = (clips: readonly { inUs: number; outUs: number }[]) =>
  clips.reduce((sum, clip) => sum + clip.outUs - clip.inUs, 0)

const saved = (page: Page) =>
  page.evaluate(async () => {
    const present = window.trimo.editorStore.state.history.present
    const loaded = await window.trimo.loadProject(present.id).catch(() => null)
    return (
      loaded?._tag === 'Ok' &&
      JSON.stringify(loaded.project.clips) === JSON.stringify(present.clips)
    )
  })

const splitFirstClip = async (page: Page) => {
  await page
    .locator('canvas[aria-label="Timeline"]')
    .click({ position: { x: 40, y: 68 } })
  await until(
    () => page.evaluate(() => window.trimo.editorStore.state.selection),
    Boolean,
    'clicking the timeline selects the first clip'
  )
  for (let frame = 0; frame < 30; frame++)
    await page.keyboard.press('ArrowRight')
  await page.keyboard.press('s')
  await expectProject(page, (p) => p.clips.length === 3, 'S splits the clip')
}

const leaveEditor = async (page: Page) => {
  await page.getByRole('link', { name: 'Back to my videos' }).click()
  await page.getByRole('button', { name: 'New project' }).waitFor()
}

flow('the app opens cross-origin isolated', async (page) => {
  const response = await page.goto('/')
  expect(response?.headers()['cross-origin-opener-policy']).toBe('same-origin')
  expect(response?.headers()['cross-origin-embedder-policy']).toBe(
    'require-corp'
  )
  await openApp(page)
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true)
  await page.getByRole('button', { name: 'New project' }).waitFor()
  await page.getByRole('button', { name: 'Import project' }).waitFor()
})

flow('timeline edits undo, redo and survive a reload', async (page) => {
  await openEditor(page)
  await importClips(page)
  const imported = await timeline(page)

  await splitFirstClip(page)
  await page.keyboard.press('Delete')
  await expectProject(
    page,
    (p) => p.clips.length === 2 && lengthUs(p.clips) < lengthUs(imported),
    'Delete removes the selected piece and closes the gap'
  )
  const edited = await timeline(page)

  await page.keyboard.press('Control+z')
  await expectProject(page, (p) => p.clips.length === 3, 'undo the delete')
  await page.keyboard.press('Control+z')
  await until(
    () => timeline(page),
    (clips) => JSON.stringify(clips) === JSON.stringify(imported),
    'undo the split'
  )
  await page.keyboard.press('Control+Shift+z')
  await page.keyboard.press('Control+y')
  await until(
    () => timeline(page),
    (clips) => JSON.stringify(clips) === JSON.stringify(edited),
    'redo both edits'
  )
  expect(await history(page)).toMatchObject({ redo: 0 })

  await until(() => saved(page), Boolean, 'the edit is saved')
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
  await until(
    () => timeline(page),
    (clips) => JSON.stringify(clips) === JSON.stringify(edited),
    'the edit survives a reload'
  )
})

flow(
  'reopening a project restores the playhead, zoom and undo',
  async (page) => {
    await openEditor(page)
    await importClips(page)
    await splitFirstClip(page)
    const duration = page.getByLabel('Duration', { exact: true })
    const playhead = page.getByLabel('Playhead position', { exact: true })
    await page.keyboard.press('End')
    await until(
      async () => [await playhead.textContent(), await duration.textContent()],
      ([at, end]) => at === end,
      'End moves the playhead to the end'
    )
    const zoomedFrom = await page.evaluate(
      () => window.trimo.initialView()?.pxPerSecond ?? 0
    )
    await page.keyboard.press('+')
    await until(
      () =>
        page.evaluate(async () => ({
          shown: window.trimo.initialView(),
          saved: await window.trimo.savedView(
            window.trimo.editorStore.state.history.present.id
          ),
        })),
      (session) =>
        session.saved.playheadUs > 0 &&
        (session.saved.view?.pxPerSecond ?? 0) > zoomedFrom &&
        JSON.stringify(session.saved.view) === JSON.stringify(session.shown),
      'the playhead and zoom are saved'
    )
    const view = await page.evaluate(() => window.trimo.initialView())
    const end = await duration.textContent()

    await leaveEditor(page)
    await page.getByText('3 clips').waitFor()
    await page.getByRole('link', { name: /^Open / }).click()
    await page.waitForURL(/\/editor\//)
    await until(
      () => playhead.textContent(),
      (at) => at === end,
      'the playhead is back at the end'
    )
    expect(await page.evaluate(() => window.trimo.initialView())).toEqual(view)
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) => p.clips.length === 2,
      'undo after reopening'
    )
  }
)

flow(
  'a .trimo export imports back as the same project',
  async (page) => {
    await withoutPickers(page)
    await openEditor(page)
    await importClips(page)
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Text', exact: true }).click()
    await tools.getByRole('button', { name: 'Add text' }).click()
    await expectProject(page, (p) => p.texts.length === 1, 'added a text')
    const original = await project(page)
    await leaveEditor(page)

    await page
      .getByRole('button', { name: `More options for ${original.name}` })
      .click()
    const download = page.waitForEvent('download')
    await page.getByRole('menuitem', { name: 'Export project…' }).click()
    const archive = await (await download).path()
    await page.getByText(`Exported ${original.name}`).waitFor()

    await choose(
      page,
      () => page.getByRole('button', { name: 'Import project' }).click(),
      archive
    )
    const copy = page.locator(
      `a[href^="/editor/"]:not([href="/editor/${original.id}"])`
    )
    await copy.click()
    await page.waitForURL(/\/editor\//)
    await page.waitForFunction((id) => {
      const present = window.trimo.editorStore.state.history.present
      return present.id !== '' && present.id !== id
    }, original.id)
    const imported = await project(page)
    expect(imported.name).toBe(original.name)
    expect(
      imported.clips.map((clip) => [clip.inUs, clip.outUs, clip.speed])
    ).toEqual(original.clips.map((clip) => [clip.inUs, clip.outUs, clip.speed]))
    expect(Object.keys(imported.assets)).toHaveLength(
      Object.keys(original.assets).length
    )
    expect(imported.texts.map((text) => text.text)).toEqual(
      original.texts.map((text) => text.text)
    )
  },
  { timeoutMs: 120_000 }
)

flow('About Trimo shows the version and the project links', async (page) => {
  await openApp(page)
  await page.getByRole('button', { name: 'About Trimo' }).click()
  const about = page.getByRole('dialog', { name: 'Trimo' })
  const version = (await Bun.file(`${import.meta.dir}/../package.json`).json())
    .version
  await about.getByText(`Version ${version}`).waitFor()
  const links = Object.fromEntries(
    await Promise.all(
      (await about.getByRole('link').all()).map(async (link) => [
        await link.textContent(),
        await link.getAttribute('href'),
      ])
    )
  )
  expect(links).toEqual({
    'Privacy policy': 'https://trimo.evuo.cc/privacidad/',
    Website: 'https://trimo.evuo.cc',
    'Source code on GitHub': 'https://github.com/nexckycort/trimo',
    'MIT License': 'https://github.com/nexckycort/trimo/blob/main/LICENSE',
    Contact: 'mailto:hello@evuo.cc',
  })
  console.log(
    'ok: the About dialog links to privacy, site, code, license and contact'
  )
})

flow('the projects list searches and sorts like the app', async (page) => {
  const createNamed = async (name: string, files: string[]) => {
    await page.getByRole('button', { name: 'New project' }).first().click()
    await page.waitForURL(/\/editor\//)
    const id = new URL(page.url()).pathname.split('/').at(-1)
    await expectProject(page, (p) => p.id === id, `opened ${name}`)
    if (files.length > 0)
      await chooseAdded(
        page,
        () => page.getByRole('button', { name: 'Add media' }).click(),
        files
      )
    await expectProject(
      page,
      (p) => p.clips.length === files.length,
      `imported into ${name}`
    )
    await page.evaluate(
      (next) => window.trimo.edit((current) => ({ ...current, name: next })),
      name
    )
    await expectProject(
      page,
      (p) => p.name === name && p.clips.length === files.length,
      `created ${name}`
    )
    await leaveEditor(page)
  }
  const shown = () =>
    page
      .getByRole('list', { name: 'Projects' })
      .getByRole('link', { name: /^Open / })
      .evaluateAll((links) =>
        links.map((link) =>
          link.getAttribute('aria-label')?.replace(/^Open /, '')
        )
      )

  await openApp(page)
  await createNamed('Día de campo', [
    `${media}/trimo-e2e-a.mp4`,
    `${media}/trimo-e2e-b.mp4`,
  ])
  await createNamed('Beach trip', [`${media}/trimo-e2e-a.mp4`])
  await createNamed('zoo', [])
  await until(shown, (names) => names.length === 3, 'three projects listed')
  expect(await shown()).toEqual(['zoo', 'Beach trip', 'Día de campo'])

  const search = page.getByRole('searchbox', { name: 'Search videos' })
  await search.fill('DIA')
  await until(
    shown,
    (names) => JSON.stringify(names) === '["Día de campo"]',
    'search ignores case and accents'
  )
  await search.fill('nothing')
  await page.getByText('No videos match “nothing”').waitFor()
  await search.press('Escape')
  await until(shown, (names) => names.length === 3, 'Escape clears the search')

  const sortBy = async (label: string) => {
    await page.getByRole('button', { name: /^Sort videos/ }).click()
    await page.getByRole('menuitemradio', { name: label }).click()
  }
  await sortBy('Name')
  await until(
    shown,
    (names) => JSON.stringify(names) === '["Beach trip","Día de campo","zoo"]',
    'sorting by name'
  )
  await sortBy('Duration')
  await until(
    shown,
    (names) => JSON.stringify(names) === '["Día de campo","Beach trip","zoo"]',
    'sorting by the longest first'
  )
})

flow('two projects made on the same day get different names', async (page) => {
  await openEditor(page)
  await expectProject(page, (p) => p.name !== '', 'the first project opens')
  const first = (await project(page)).name
  await leaveEditor(page)
  await page.getByRole('button', { name: 'New project' }).click()
  await page.waitForURL(/\/editor\//)
  await expectProject(
    page,
    (p) => p.name === `${first} (2)`,
    'the second project is numbered'
  )
})
