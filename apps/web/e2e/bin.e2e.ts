import { expect } from 'bun:test'
import { layoutClips } from '@trimo/core'
import type { Page } from 'playwright'
import {
  choose,
  expectProject,
  flow,
  media,
  openEditor,
  project,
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
