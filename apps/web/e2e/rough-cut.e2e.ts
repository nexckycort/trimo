import { expect } from 'bun:test'
import {
  addCaptionCues,
  CAPTION_STYLE_IDS,
  layoutClips,
  projectDurationUs,
} from '@trimo/core'
import { Schema } from 'effect'
import type { Locator, Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  history,
  media,
  openEditor,
  project,
  until,
} from './support/app'
import { pairAgent, startMcp } from './support/mcp'

const gaps = `${media}/trimo-e2e-gaps.mp4`
const NEAR_US = 80_000

const item = <T>(items: readonly T[], index: number) => {
  const found = items[index]
  if (found === undefined) throw new Error(`Missing item ${index}`)
  return found
}

const near = (actual: number, expected: number) =>
  Math.abs(actual - expected) <= NEAR_US

const shows = (locator: Locator, pattern: RegExp | string) =>
  until(
    () => locator.innerText().catch(() => ''),
    (text) =>
      typeof pattern === 'string' ? text === pattern : pattern.test(text),
    `shows ${pattern}`
  )

const addClips = async (page: Page, files: string[]) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    files
  )
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit' }).click()
  return {
    tools,
    inspector: page.getByRole('complementary', { name: 'Inspector' }),
  }
}

flow('remove silences cuts the gaps in one undo step', async (page) => {
  const { tools, inspector } = await addClips(page, [gaps])
  await expectProject(page, (p) => p.clips.length === 1, 'clip on the track')
  const captioned = addCaptionCues(
    await project(page),
    [
      { startUs: 3_200_000, endUs: 3_800_000, text: 'first' },
      { startUs: 5_200_000, endUs: 5_800_000, text: 'second' },
    ],
    CAPTION_STYLE_IDS[0] ?? 'classic',
    (index) => `caption-${index}`
  )
  await page.evaluate((next) => window.trimo.edit(() => next), captioned)
  const before = await history(page)

  await tools.getByRole('button', { name: 'Silences' }).click()
  const status = inspector.locator('p[role="status"]')
  await shows(status, /Removes 2 silences, 2\.[56] s/)
  await inspector.getByRole('button', { name: 'Remove silences' }).click()

  await expectProject(page, (p) => p.clips.length === 3, 'clip split in three')
  const cut = await project(page)
  expect(near(projectDurationUs(cut), 3_400_000)).toBe(true)
  const placed = layoutClips(cut.clips)
  placed.slice(1).forEach((clip, index) => {
    expect(clip.startUs).toBe(item(placed, index).endUs)
  })
  expect(near(item(cut.texts, 0).startUs, 1_400_000)).toBe(true)
  expect(near(item(cut.texts, 1).startUs, 2_600_000)).toBe(true)
  expect(item(cut.texts, 0).endUs - item(cut.texts, 0).startUs).toBe(600_000)
  expect((await history(page)).steps).toBe(before.steps + 1)
  await shows(status, 'No silences found')

  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) =>
      p.clips.length === 1 &&
      projectDurationUs(p) === 6_000_000 &&
      item(p.texts, 0).startUs === 3_200_000,
    'one undo restores the clip and the captions'
  )
})

flow('remove silences can cut every clip', async (page) => {
  const { tools, inspector } = await addClips(page, [gaps, gaps])
  await expectProject(page, (p) => p.clips.length === 2, 'two clips')

  await tools.getByRole('button', { name: 'Silences' }).click()
  await shows(inspector.locator('p[role="status"]'), /Removes 2 silences/)
  await inspector.getByRole('radio', { name: 'All clips' }).click()
  await shows(
    inspector.locator('p[role="status"]'),
    /Removes 4 silences, 5\.[12] s/
  )
  await inspector.getByRole('button', { name: 'Remove silences' }).click()

  await expectProject(page, (p) => p.clips.length === 6, 'both clips cut')
  expect(near(projectDurationUs(await project(page)), 6_800_000)).toBe(true)
})

flow('snap cuts moves a cut onto the nearest beat', async (page) => {
  const { tools, inspector } = await addClips(page, [gaps, gaps])
  await expectProject(page, (p) => p.clips.length === 2, 'two clips')
  await page.evaluate(() =>
    window.trimo.edit((p) => ({
      ...p,
      clips: p.clips.map((clip) => ({ ...clip, outUs: 4_000_000 })),
    }))
  )
  const snap = tools.getByRole('button', { name: 'Snap cuts' })
  await until(() => snap.isDisabled(), Boolean, 'Snap cuts waits for beats')

  await page.evaluate(() =>
    window.trimo.edit((p) => ({
      ...p,
      markers: [{ id: 'beat', timeUs: 4_100_000 }],
    }))
  )
  const before = await history(page)
  await snap.click()
  await shows(inspector.locator('p[role="status"]'), 'Snaps 1 cut to the beat')
  await inspector.getByRole('button', { name: 'Snap to beat' }).click()

  await expectProject(
    page,
    (p) => layoutClips(p.clips)[1]?.startUs === 4_100_000,
    'the cut sits on the beat'
  )
  const snapped = await project(page)
  expect(projectDurationUs(snapped)).toBe(8_000_000)
  expect(item(snapped.clips, 0).outUs).toBe(4_100_000)
  expect(item(snapped.clips, 1).inUs).toBe(100_000)
  expect((await history(page)).steps).toBe(before.steps + 1)
  await shows(inspector.locator('p[role="status"]'), 'No cut is near a beat')

  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => layoutClips(p.clips)[1]?.startUs === 4_000_000,
    'one undo puts the cut back'
  )
})

flow('an agent removes silences and snaps cuts', async (page) => {
  const mcp = startMcp()
  try {
    await pairAgent(page, mcp)
    await mcp.tool('create_project', { name: 'Rough cut' })
    await page.waitForURL(/\/editor\//)
    await mcp.tool('import_media', { paths: [gaps] })
    await expectProject(page, (p) => p.clips.length === 1, 'imported fixture')
    const assetId = item((await project(page)).clips, 0).assetId
    const analysis = await mcp.tool('analyze_media', {
      assetId,
      kinds: ['silences'],
    })
    const silences = Schema.decodeUnknownSync(
      Schema.Struct({
        audio: Schema.Struct({
          silence: Schema.Array(
            Schema.Struct({ startUs: Schema.Number, endUs: Schema.Number })
          ),
        }),
      })
    )(analysis.value).audio.silence
    expect(silences).toHaveLength(2)

    await mcp.tool('remove_silences', { assetId, silences, paddingUs: 100_000 })
    await expectProject(page, (p) => p.clips.length === 3, 'silences removed')
    expect(near(projectDurationUs(await project(page)), 3_400_000)).toBe(true)

    const second = item((await project(page)).clips, 1)
    const cutUs = item(layoutClips((await project(page)).clips), 1).startUs
    await mcp.tool('set_markers', { add: [cutUs + 60_000] })
    await mcp.tool('snap_cuts_to_beat', { toleranceUs: 100_000 })
    await until(
      () => project(page),
      (p) =>
        layoutClips(p.clips).some((clip) => clip.startUs === cutUs + 60_000),
      'a cut snapped to the marker'
    )
    expect(item((await project(page)).clips, 1).id).toBe(second.id)
  } finally {
    await mcp.stop()
  }
})
