import { layoutClips } from '@trimo/core'
import type { Page } from 'playwright'
import {
  choose,
  expectProject,
  flow,
  media,
  openEditor,
  project,
  until,
} from './support/app'

const TRACK_MIDDLE_Y = 68

const settledView = async (page: Page) => {
  const read = () => page.evaluate(() => window.trimo.initialView())
  await until(read, Boolean, 'the timeline reports its view')
  let previous = await read()
  for (;;) {
    await Bun.sleep(400)
    const current = await read()
    if (JSON.stringify(current) === JSON.stringify(previous)) return current!
    previous = current
  }
}

const xOf = async (page: Page, timeUs: number) => {
  const view = await settledView(page)
  return ((timeUs - view.startUs) * view.pxPerSecond) / 1_000_000
}

const firstCut = async (page: Page) => {
  const clips = layoutClips((await project(page)).clips)
  const outgoing = clips.at(0)
  const incoming = clips.at(1)
  if (!outgoing || !incoming) throw new Error('there is no cut')
  return {
    x: await xOf(page, (outgoing.endUs + incoming.startUs) / 2),
    y: TRACK_MIDDLE_Y,
  }
}

const selection = (page: Page) =>
  page.evaluate(() => window.trimo.editorStore.state.selection)

flow('clicking a cut on the timeline opens its transition', async (page) => {
  await openEditor(page)
  await choose(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
  )
  await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
  const first = (await project(page)).clips[0]
  if (!first) throw new Error('the import left no clip')
  const timeline = page.locator('canvas[aria-label="Timeline"]')
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await timeline.click({ position: await firstCut(page) })
  await until(
    () => selection(page),
    (current) => current?.scope === 'transition' && current.id === first.id,
    'the cut selects the transition of the outgoing clip'
  )
  await inspector.getByRole('radio', { name: 'Wipe' }).click()
  await expectProject(
    page,
    (p) => p.clips[0]?.transition?.kind === 'wipe',
    'the panel edits that transition'
  )

  await timeline.click({ position: await firstCut(page) })
  await until(
    () => selection(page),
    (current) => current === null,
    'clicking the selected cut again clears the selection'
  )
  await inspector.getByRole('radio', { name: 'Wipe' }).waitFor({
    state: 'detached',
  })

  await timeline.click({ position: await firstCut(page) })
  await timeline.press('Delete')
  await expectProject(
    page,
    (p) => p.clips.length === 2 && !p.clips[0]?.transition,
    'Delete on a selected transition removes it, not the clips'
  )
})
