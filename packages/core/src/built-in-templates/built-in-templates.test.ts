import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { isDecoration } from '../decorations.ts'
import { toEngineTimeline } from '../engine.ts'
import { imageAsset, videoAsset } from '../fixtures.test-support.ts'
import { FONT_CATALOG } from '../font-catalog.ts'
import { fillScale, fitSize, setClipCrop } from '../framing.ts'
import { transformAtOffset } from '../keyframes.ts'
import { NO_CROP, Project } from '../project.ts'
import {
  fillSlot,
  projectFromTemplate,
  slotStartRange,
  templateSlots,
} from '../template.ts'
import { clipDurationUs, projectEndUs } from '../timeline.ts'
import {
  arrangePicks,
  coverSlot,
  isBuiltInTemplate,
  spreadPicks,
  swapCoveredSlots,
  YEAR_END_BEAT_US,
  YEAR_END_DURATION_US,
  YEAR_END_SLOTS,
  yearEndTemplate,
} from './index.ts'

const template = yearEndTemplate({
  name: 'Year end',
  words: {
    rewind: 'rewinding 2026…',
    remember: 'remember?',
    verbs: ['LAUGHED', 'TRAVELED', 'DANCED', 'LOVED'],
    thanks: 'thank you',
  },
  poster: { uri: 'file:///poster.jpg', width: 1080, height: 1920 },
  musicUri: 'file:///music.m4a',
})
const project = template.project

const made = (picks: Parameters<typeof spreadPicks>[1]) => {
  const result = projectFromTemplate(template, spreadPicks(project, picks), {
    id: 'p1',
    name: 'Mine',
    now: 1,
  })
  if (!result) throw new Error('The picks do not fit')
  return arrangePicks(result)
}

describe('yearEndTemplate', () => {
  test('is a valid project that ends with its music', () => {
    expect(Schema.is(Project)(project)).toBe(true)
    expect(isBuiltInTemplate(template.id)).toBe(true)
    expect(project.clips).toHaveLength(YEAR_END_SLOTS)
    expect(projectEndUs(project)).toBe(YEAR_END_DURATION_US)
  })

  test('cuts on the beat', () => {
    expect(
      templateSlots(project).filter((slot) => slot.startUs % YEAR_END_BEAT_US)
    ).toEqual([])
  })

  test('keeps the single-track composition low-end phones play smoothly', () => {
    const timeline = toEngineTimeline(project)
    const shownAt = (timeUs: number) =>
      timeline.texts.filter(
        (text) => text.startUs <= timeUs && text.endUs > timeUs
      ).length

    expect(timeline.overlays).toEqual([])
    expect(timeline.segments.every((segment) => !segment.transition)).toBe(true)
    expect(
      Math.max(...timeline.texts.map((text) => shownAt(text.startUs)))
    ).toBeLessThanOrEqual(7)
  })

  test('only uses bundled fonts', () => {
    const bundled = new Set(FONT_CATALOG.map((font) => font.id))
    expect(
      project.texts.filter(
        (text) => !isDecoration(text) && !bundled.has(text.font)
      )
    ).toEqual([])
  })

  test('no move uncovers the edge of the frame', () => {
    const canvas = project.canvas
    const uncovered = project.clips.filter((clip) =>
      Array.from({ length: 61 }, (_, step) =>
        transformAtOffset(clip, (clipDurationUs(clip) * step) / 60)
      ).some((transform) => {
        const spare =
          transform.scale -
          fillScale(canvas, NO_CROP, canvas, transform.rotation)
        return spare / 2 < Math.abs(transform.x - 0.5) - 1e-9
      })
    )
    expect(uncovered.map((clip) => clip.id)).toEqual([])
  })
})

describe('spreadPicks', () => {
  test('repeats a few picks in order until every slot is full', () => {
    const picks = [imageAsset('a'), imageAsset('b'), imageAsset('c')]
    const slots = spreadPicks(project, picks)

    expect(slots.filter(Boolean)).toHaveLength(YEAR_END_SLOTS)
    expect(slots.slice(0, 5).map((asset) => asset?.id)).toEqual([
      'a',
      'b',
      'c',
      'a',
      'b',
    ])
  })

  test('puts a short video only where it fits', () => {
    const slots = spreadPicks(project, [
      videoAsset('short', 600_000),
      imageAsset('photo'),
    ])

    expect(slots[0]?.id).toBe('photo')
    expect(slots.some((asset) => asset?.id === 'short')).toBe(true)
    expect(slots.filter(Boolean)).toHaveLength(YEAR_END_SLOTS)
  })

  test('closes with the videos when there are any', () => {
    const slots = spreadPicks(project, [
      videoAsset('v1', 60_000_000),
      videoAsset('v2', 60_000_000),
      imageAsset('photo'),
    ])

    expect(slots.slice(-4).map((asset) => asset?.id)).toEqual([
      'v1',
      'v2',
      'v1',
      'v2',
    ])
  })

  test('shows every pick once when there is one per slot', () => {
    const picks = Array.from({ length: YEAR_END_SLOTS }, (_, index) =>
      index < 2 ? videoAsset(`v${index}`, 60_000_000) : imageAsset(`p${index}`)
    )
    const shown = spreadPicks(project, picks).filter(Boolean)

    expect(new Set(shown).size).toBe(YEAR_END_SLOTS)
    expect(shown.slice(-2).map((asset) => asset?.id)).toEqual(['v0', 'v1'])
  })

  test('leaves the slots empty without picks', () => {
    expect(spreadPicks(project, []).every((asset) => !asset)).toBe(true)
  })
})

describe('arrangePicks', () => {
  test('every pick fills the canvas, whatever its shape', () => {
    const result = made([videoAsset('wide', 60_000_000), imageAsset('tall')])

    result.clips.forEach((clip) => {
      const size = fitSize(
        result.assets[clip.assetId] ?? { width: 0, height: 0 },
        clip.crop,
        result.canvas
      )
      expect(size.width).toBeCloseTo(result.canvas.width, 3)
      expect(size.height).toBeCloseTo(result.canvas.height, 3)
    })
  })

  test('a repeated video shows a different moment each time', () => {
    const result = made([videoAsset('only', 60_000_000)])
    const starts = result.clips
      .filter((clip) => clip.assetId === 'only')
      .map((clip) => clip.inUs)

    expect(new Set(starts).size).toBe(starts.length)
    result.clips.forEach((clip) => {
      const range = slotStartRange(result, clip.id)!
      expect(clip.inUs).toBeLessThanOrEqual(range.maxInUs)
    })
  })

  test('drops the poster and keeps the music', () => {
    const result = made([imageAsset('a')])

    expect(Object.values(result.assets).map((asset) => asset.kind)).toEqual(
      expect.arrayContaining(['image', 'audio'])
    )
    expect(Object.keys(result.assets)).toHaveLength(2)
  })
})

describe('coverSlot', () => {
  test('crops new media of another shape to the canvas', () => {
    const base = made([imageAsset('tall')])
    const wide = videoAsset('wide', 60_000_000)
    const filled = coverSlot(fillSlot(base, 'shot-1', wide), 'shot-1')

    expect(filled.clips[0]?.crop.left).toBeCloseTo((1 - (9 / 16) ** 2) / 2, 6)
    expect(filled.clips[0]?.crop.top).toBe(0)
    expect(coverSlot(filled, 'missing')).toBe(filled)
  })
})

describe('swapCoveredSlots', () => {
  test('takes the part of the picture the user chose along with the video', () => {
    const base = made([videoAsset('wide', 60_000_000), imageAsset('tall')])
    const crop = { left: 0.1, right: 0.5, top: 0, bottom: 0 }
    const reframed = setClipCrop(base, 'shot-1', crop)
    const swapped = swapCoveredSlots(reframed, 'shot-1', 'shot-2')

    expect(swapped.clips[1]).toMatchObject({ assetId: 'wide', crop })
    expect(swapped.clips[0]?.crop).toEqual(reframed.clips[1]?.crop)
    expect(swapCoveredSlots(reframed, 'shot-1', 'shot-1')).toBe(reframed)
  })
})
