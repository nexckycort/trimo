import { expect } from 'bun:test'
import { layoutClips } from '@trimo/core'
import type { Page } from 'playwright'
import {
  choose,
  expectProject,
  flow,
  gpuFlow,
  history,
  media,
  openEditor,
  previewLuma,
  project,
  until,
} from './support/app'

const CLIP_LANE_Y = 68

const addFromBin = async (page: Page) => {
  await page.getByTestId('bin-item').first().hover()
  await page.getByRole('button', { name: 'Add to the timeline' }).click()
}

flow('imported media waits in the bin until it is added', async (page) => {
  await openEditor(page)
  await choose(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
  )
  await expectProject(
    page,
    (p) => p.clips.length === 0,
    'the timeline stays empty'
  )
  await page.getByTestId('bin-item').first().waitFor()
  await expectProject(
    page,
    (p) => Object.keys(p.assets).length === 2,
    'both files wait in the bin'
  )

  await addFromBin(page)
  await expectProject(page, (p) => p.clips.length === 1, 'the plus adds a clip')
  await expectProject(
    page,
    (p) => layoutClips(p.clips)[0]?.startUs === 0,
    'the clip opens the timeline'
  )

  await page.getByRole('button', { name: 'Add all' }).click()
  await expectProject(
    page,
    (p) => p.clips.length === 2,
    'Add all empties the bin'
  )
  await page.getByTestId('bin-item').waitFor({ state: 'detached' })

  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.clips.length === 1,
    'undo removes the batch in one step'
  )
  await page.getByTestId('bin-item').first().waitFor()
})

flow('a bin item drops onto the timeline where it lands', async (page) => {
  await openEditor(page)
  await choose(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await page.getByTestId('bin-item').waitFor()
  await page.dragAndDrop(
    '[data-testid="bin-item"]',
    'canvas[aria-label="Timeline"]',
    { targetPosition: { x: 400, y: CLIP_LANE_Y } }
  )
  await expectProject(
    page,
    (p) => p.clips.length === 1,
    'the drop adds the clip'
  )
  const placed = await project(page)
  expect(placed.clips[0]?.assetId).toBe(Object.keys(placed.assets)[0])
  await page.getByTestId('bin-item').waitFor({ state: 'detached' })
})

flow(
  'removing a bin item deletes its media and forgets the asset',
  async (page) => {
    await openEditor(page)
    await choose(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await page.getByTestId('bin-item').waitFor()
    await page.getByTestId('bin-item').hover()
    await page.getByRole('button', { name: 'Remove from the bin' }).click()
    await expectProject(
      page,
      (p) => Object.keys(p.assets).length === 0,
      'the asset leaves the project'
    )
    await page.getByTestId('bin-item').waitFor({ state: 'detached' })
  }
)

flow('a bin item previews in the viewer before it is added', async (page) => {
  await openEditor(page)
  await choose(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
  )
  const items = page.getByTestId('bin-item')
  await items.nth(1).waitFor()
  const viewer = page.getByRole('region', { name: 'Preview' })
  const source = viewer.getByRole('group', { name: 'Source preview' })
  const preview = (index: number) =>
    items.nth(index).getByRole('button', { name: 'Preview before adding' })
  const overlays = viewer.getByRole('application')
  await overlays.waitFor()
  const before = await history(page)

  await preview(0).click()
  await source.waitFor()
  await viewer.getByTestId('source-badge').waitFor()
  expect(await preview(0).getAttribute('aria-pressed')).toBe('true')
  expect(await overlays.isHidden()).toBe(true)

  await source.getByRole('slider', { name: 'Source position' }).fill('1000000')
  await until(
    () => source.getByRole('status', { name: 'Playhead position' }).innerText(),
    (text) => text === '00:01:00',
    'scrubbing the source moves its own time'
  )
  await source.getByRole('button', { name: 'Play' }).click()
  await source.getByRole('button', { name: 'Pause' }).waitFor()
  await page.keyboard.press('Space')
  await source.getByRole('button', { name: 'Play' }).waitFor()
  expect(await page.evaluate(() => window.trimo.playheadUs())).toBe(0)
  expect(await history(page)).toEqual(before)
  expect((await project(page)).clips).toHaveLength(0)

  await preview(1).click()
  expect(await preview(1).getAttribute('aria-pressed')).toBe('true')
  expect(await preview(0).getAttribute('aria-pressed')).toBe('false')
  await page.keyboard.press('Escape')
  await source.waitFor({ state: 'detached' })
  await viewer.getByRole('button', { name: 'Play' }).waitFor()
  expect(await history(page)).toEqual(before)

  await preview(0).click()
  await source.getByRole('button', { name: 'Add to the timeline' }).click()
  await expectProject(
    page,
    (p) => p.clips.length === 1,
    'the source bar adds the previewed item'
  )
  await source.waitFor({ state: 'detached' })
  expect((await history(page)).steps).toBe(before.steps + 1)

  await preview(0).click()
  await source.waitFor()
  await page.dragAndDrop(
    '[data-testid="bin-item"]',
    'canvas[aria-label="Timeline"]',
    { targetPosition: { x: 600, y: CLIP_LANE_Y } }
  )
  await expectProject(
    page,
    (p) => p.clips.length === 2,
    'a previewed item still drops onto the timeline'
  )
  await source.waitFor({ state: 'detached' })
  await viewer.getByRole('button', { name: 'Play' }).waitFor()
  await overlays.waitFor()
})

await gpuFlow(
  'the viewer shows a previewed bin item and returns to the timeline',
  async (page) => {
    await openEditor(page)
    await choose(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const item = page.getByTestId('bin-item')
    await item.waitFor()
    const empty = await previewLuma(page)
    await item.getByRole('button', { name: 'Preview before adding' }).click()
    await until(
      () => previewLuma(page),
      (luma) => Math.abs(luma - empty) > 5,
      'the viewer draws the source'
    )
    await page.keyboard.press('Escape')
    await until(
      () => previewLuma(page),
      (luma) => Math.abs(luma - empty) < 2,
      'the viewer is back on the empty timeline'
    )
    expect((await project(page)).clips).toHaveLength(0)
  }
)
