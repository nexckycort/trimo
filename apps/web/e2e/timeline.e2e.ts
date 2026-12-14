import { expect } from 'bun:test'
import { layoutClips } from '@trimo/core'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  media,
  movePlayhead,
  openEditor,
  project,
  until,
} from './support/app'

const TRACK_MIDDLE_Y = 68
const CLIP_KEYFRAME_Y = 92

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
  await chooseAdded(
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

flow(
  'the scrollbar and shift+wheel scroll the timeline and its header mutes the clips',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
    )
    await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
    const timeline = page.locator('canvas[aria-label="Timeline"]')
    await timeline.focus()
    for (let step = 0; step < 6; step++) await page.keyboard.press('=')
    const zoomed = await settledView(page)
    const thumb = page.locator('[data-slot="timeline-scrollbar"] > div')
    const box = await thumb.boundingBox()
    if (!box) throw new Error('the scrollbar shows no thumb')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 200, box.y + box.height / 2, {
      steps: 5,
    })
    await page.mouse.up()
    const dragged = await settledView(page)
    if (dragged.startUs <= zoomed.startUs)
      throw new Error('dragging the thumb did not scroll forward')

    const canvasBox = await timeline.boundingBox()
    if (!canvasBox) throw new Error('the timeline has no box')
    await page.mouse.move(canvasBox.x + 300, canvasBox.y + 60)
    await page.keyboard.down('Shift')
    await page.mouse.wheel(0, -300)
    await page.keyboard.up('Shift')
    const wheeled = await settledView(page)
    if (wheeled.startUs >= dragged.startUs)
      throw new Error('shift+wheel did not scroll back')
    if (wheeled.pxPerSecond !== dragged.pxPerSecond)
      throw new Error('shift+wheel zoomed')

    await page.getByRole('button', { name: 'Mute clip audio' }).click()
    await expectProject(
      page,
      (p) => p.mainTrackMuted === true,
      'the main track header mutes the clips'
    )
    await page.getByRole('button', { name: 'Unmute clip audio' }).click()
    await expectProject(
      page,
      (p) => p.mainTrackMuted === false,
      'and unmutes them'
    )
  }
)

flow(
  'clicking a keyframe on the timeline moves the playhead to it',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    await page.keyboard.press('e')
    await movePlayhead(page, 1_000_000)
    await until(
      () => page.evaluate(() => window.trimo.playheadUs()),
      (timeUs) => timeUs === 1_000_000,
      'the playhead reaches 1 s'
    )
    await page.keyboard.press('p')
    await expectProject(
      page,
      (p) => p.clips[0]?.keyframes[0]?.offsetUs === 1_000_000,
      'P adds a keyframe at the playhead'
    )
    await movePlayhead(page, 200_000)
    const steps = await page.evaluate(
      () => window.trimo.editorStore.state.history.past.length
    )
    const timeline = page.locator('canvas[aria-label="Timeline"]')
    await timeline.click({
      position: { x: (await xOf(page, 1_000_000)) + 3, y: CLIP_KEYFRAME_Y },
    })
    await until(
      () => page.evaluate(() => window.trimo.playheadUs()),
      (timeUs) => timeUs === 1_000_000,
      'the click seeks to the keyframe'
    )
    await until(
      () =>
        page.evaluate(() => ({
          steps: window.trimo.editorStore.state.history.past.length,
          scope: window.trimo.editorStore.state.selection?.scope,
        })),
      (state) => state.steps === steps && state.scope === 'clip',
      'the clip stays selected and nothing is edited'
    )
  }
)

const AUDIO_TOP = 148
const AUDIO_ROW_STEP = 40
const audioRowY = (track: number) => AUDIO_TOP + track * AUDIO_ROW_STEP + 18

const trackOf = (current: Awaited<ReturnType<typeof project>>, id: string) =>
  current.audioClips.find((clip) => clip.id === id)

flow(
  'audio tracks keep their clips, mute from their header and take dragged clips',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    await page.evaluate(() =>
      window.trimo.edit((current) => {
        const clip = {
          assetId: current.clips[0]?.assetId ?? '',
          startUs: 0,
          inUs: 0,
          outUs: 1_000_000,
          volume: 1,
          fadeInUs: 0,
          fadeOutUs: 0,
        }
        return {
          ...current,
          audioClips: [
            { ...clip, id: 'low', track: 0 },
            { ...clip, id: 'high', track: 1 },
          ],
        }
      })
    )

    await page.getByRole('button', { name: 'Mute audio track 2' }).click()
    await expectProject(
      page,
      (p) => p.audioTracks[1]?.muted && !p.audioTracks[0]?.muted,
      'the second track header mutes only that track'
    )
    await page.getByRole('button', { name: 'Unmute audio track 2' }).click()
    await expectProject(page, (p) => !p.audioTracks[1]?.muted, 'and unmutes it')

    const box = await page
      .locator('canvas[aria-label="Timeline"]')
      .boundingBox()
    if (!box) throw new Error('the timeline has no box')
    const drag = async (
      from: { us: number; track: number },
      to: { us: number; track: number }
    ) => {
      await page.mouse.move(
        box.x + (await xOf(page, from.us)),
        box.y + audioRowY(from.track)
      )
      await page.mouse.down()
      await page.mouse.move(
        box.x + (await xOf(page, to.us)),
        box.y + audioRowY(to.track),
        { steps: 8 }
      )
      await page.mouse.up()
    }

    await drag({ us: 500_000, track: 1 }, { us: 2_500_000, track: 0 })
    await expectProject(
      page,
      (p) =>
        trackOf(p, 'high')?.track === 0 &&
        (trackOf(p, 'high')?.startUs ?? 0) >= 1_000_000 &&
        p.audioTracks.length === 1,
      'dragging a clip up after the other one shares the first track'
    )
    await drag({ us: 500_000, track: 0 }, { us: 2_500_000, track: 0 })
    await expectProject(
      page,
      (p) => trackOf(p, 'low')?.track === 1,
      'dropping on an occupied spot goes to the nearest free track'
    )
    await drag({ us: 2_500_000, track: 1 }, { us: 2_500_000, track: 2 })
    await expectProject(
      page,
      (p) => trackOf(p, 'low')?.track === 2 && trackOf(p, 'high')?.track === 0,
      'dragging a clip below the last track opens a new one'
    )
  }
)

flow(
  'a marquee drag selects many clips and Delete clears them all',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
    )
    await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
    const box = (await page
      .locator('canvas[aria-label="Timeline"]')
      .boundingBox())!
    await page.mouse.move(box.x + (await xOf(page, 1_000_000)), box.y + 124)
    await page.mouse.down()
    await page.mouse.move(
      box.x + (await xOf(page, 5_000_000)),
      box.y + CLIP_KEYFRAME_Y,
      { steps: 6 }
    )
    await page.mouse.up()
    await page.keyboard.press('Delete')
    await expectProject(
      page,
      (p) => p.clips.length === 0,
      'the marquee deleted both clips in one step'
    )
  }
)

flow('copy and paste duplicate clips in one undo step each', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  const first = (await project(page)).clips[0]
  if (!first) throw new Error('the import left no clip')
  const timeline = page.locator('canvas[aria-label="Timeline"]')
  await timeline.click({
    position: { x: await xOf(page, 500_000), y: TRACK_MIDDLE_Y },
  })

  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  await expectProject(
    page,
    (p) => p.clips.length === 2,
    'paste duplicated the clip'
  )
  const pasted = (await project(page)).clips[1]
  if (!pasted) throw new Error('the paste left no clip')
  expect(pasted.assetId).toBe(first.assetId)
  expect(pasted.inUs).toBe(first.inUs)
  expect(pasted.outUs).toBe(first.outUs)

  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.clips.length === 1,
    'one undo removes the paste'
  )

  await timeline.click({
    position: { x: await xOf(page, 500_000), y: TRACK_MIDDLE_Y },
  })
  await page.keyboard.press('Control+x')
  await expectProject(
    page,
    (p) => p.clips.length === 0 && Object.keys(p.assets).length === 1,
    'cut removes the clip and keeps its asset in the bin'
  )
  await page.keyboard.press('Control+v')
  await expectProject(
    page,
    (p) => p.clips.length === 1,
    'paste restores the cut clip'
  )
})

flow('Shift+S splits and drops what is behind the playhead', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await movePlayhead(page, 2_000_000)
  await page.keyboard.press('Shift+s')
  await expectProject(
    page,
    (p) => p.clips.length === 1 && p.clips[0]?.inUs === 2_000_000,
    'split and delete back kept the tail'
  )

  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.clips.length === 1 && p.clips[0]?.inUs === 0,
    'undo restored the clip'
  )

  await page.keyboard.press('Control+Shift+s')
  await expectProject(
    page,
    (p) => p.clips.length === 1 && p.clips[0]?.outUs === 2_000_000,
    'split and delete forward kept the head'
  )
})
