import { expect } from 'bun:test'
import {
  openEditorWith,
  expectProject,
  flow,
  media,
  movePlayhead,
  project,
  until,
} from './support/app'

const fixture = `${media}/trimo-e2e-a.mp4`

flow('tools win over playback keys and each press runs once', async (page) => {
  await openEditorWith(page, fixture)
  await expectProject(page, (p) => p.clips.length === 1, 'imported one clip')
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit' }).click()
  const duplicate = tools.getByRole('button', { name: 'Duplicate' })
  expect(await duplicate.getAttribute('aria-keyshortcuts')).toBe('D')

  await page.keyboard.down('d')
  await page.keyboard.down('d')
  await page.keyboard.down('d')
  await page.keyboard.up('d')
  await expectProject(page, (p) => p.clips.length === 2, 'holding D')
  await page.waitForTimeout(300)
  const original = (await project(page)).clips
  expect(original).toHaveLength(2)

  await movePlayhead(page, 1_000_000)
  await page.keyboard.press('f')
  const result = await expectProject(
    page,
    (p) => p.clips.length === 4,
    'F splits the clip and inserts a still'
  )
  const video = original[0]
  const still = result.clips[1]
  if (!video || !still) throw new Error('Missing the source or the still')
  expect(result.clips[0]).toMatchObject({
    assetId: video.assetId,
    inUs: 0,
    outUs: 1_000_000,
  })
  expect(result.assets[still.assetId]?.kind).toBe('image')
  expect(result.clips[2]).toMatchObject({
    assetId: video.assetId,
    inUs: 1_000_000,
    outUs: video.outUs,
  })
  expect(result.clips[3]).toEqual(original[1])
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull()

  const frozen = result.clips.length
  await page.evaluate(() => {
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
  })
  await page.keyboard.press('Control+z')
  expect((await project(page)).clips.length).toBe(frozen)
  await page.evaluate(() => document.activeElement?.remove())
  await page.keyboard.press('Control+z')
  await expectProject(page, (p) => p.clips.length === 2, 'undo')
  await page.keyboard.press('Control+y')
  await expectProject(page, (p) => p.clips.length === frozen, 'redo')

  for (let step = 0; step < 4; step++) await page.keyboard.press('Escape')
  await tools
    .getByRole('button', { name: 'Back', exact: true })
    .waitFor({ state: 'hidden' })

  const rate = () => page.evaluate(() => window.trimo.playbackRate())
  const stopped = await rate()
  await movePlayhead(page, 0)
  await page
    .getByRole('region', { name: 'Preview' })
    .getByRole('button', { name: 'Play', exact: true })
    .focus()
  await page.keyboard.press('Space')
  await page.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  await page.keyboard.press('k')
  await until(rate, (value) => value === stopped, 'K stops playback')
})
