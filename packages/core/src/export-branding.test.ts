import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { setCanvasRatio } from './canvas.ts'
import { toEngineTimeline } from './engine.ts'
import {
  OUTRO_US,
  watermarkBox,
  type WatermarkPlace,
  withBranding,
} from './export-branding.ts'
import { defaultExportSettings, estimateExportBytes } from './export.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { createProject, Project } from './project.ts'
import { projectEndUs } from './timeline.ts'

const project = setCanvasRatio(projectWith(videoAsset('a', 4_000_000)), '9:16')
const outro = { uri: 'file:///outro.png', width: 1440, height: 1440 }
const corner = { side: 'right', edge: 'bottom' } as const

const fontUri = 'file:///mark.ttf'

const markAt = (place: WatermarkPlace, target = project) => {
  const watermark = { place, fontUri }
  const mark = withBranding(target, { watermark, outro: null }).texts[0]
  if (!mark) throw new Error('The project has no watermark')
  return mark
}

describe('withBranding', () => {
  test('leaves the project alone when both are off', () => {
    expect(withBranding(project, { watermark: null, outro: null })).toBe(
      project
    )
  })

  test('shows the watermark over the whole video and not over the outro', () => {
    const branded = withBranding(project, {
      watermark: { place: corner, fontUri },
      outro,
    })

    expect(branded.texts).toHaveLength(1)
    expect(branded.texts[0]).toMatchObject({ startUs: 0, endUs: 4_000_000 })
  })

  test('draws the logo with the font it brings', () => {
    const branded = withBranding(project, {
      watermark: { place: corner, fontUri },
      outro: null,
    })

    expect(Schema.is(Project)(branded)).toBe(true)
    expect(toEngineTimeline(branded).fonts).toEqual({ 'trimo-mark': fontUri })
  })

  test('mirrors the watermark between corners', () => {
    const top = markAt({ side: 'left', edge: 'top' })
    const bottom = markAt(corner)

    expect(top.x + bottom.x).toBeCloseTo(1, 6)
    expect(top.y + bottom.y).toBeCloseTo(1, 6)
    expect(top.x).toBeLessThan(0.15)
    expect(top.y).toBeLessThan(0.1)
  })

  test('leaves the same margin on both edges of the corner', () => {
    const canvas = { width: 1920, height: 1080 }
    const box = watermarkBox(canvas, corner)

    expect(canvas.width - box.x - box.width).toBeCloseTo(54, 6)
    expect(canvas.height - box.y - box.height).toBeCloseTo(54, 6)
  })

  test('keeps the watermark the same size in portrait and landscape', () => {
    const wide = setCanvasRatio(project, '16:9')
    const portrait = markAt(corner)
    const landscape = markAt(corner, wide)

    expect(landscape.size * wide.canvas.height).toBeCloseTo(
      portrait.size * project.canvas.height,
      6
    )
  })

  test('ends with a card that covers the frame', () => {
    const branded = withBranding(project, { watermark: null, outro })

    expect(Schema.is(Project)(branded)).toBe(true)
    expect(projectEndUs(branded)).toBe(4_000_000 + OUTRO_US)
    expect(branded.clips.at(-1)?.transform.scale).toBeCloseTo(16 / 9, 6)
    expect(toEngineTimeline(branded).durationUs).toBe(4_000_000 + OUTRO_US)
  })

  test('has nothing to sign in an empty project', () => {
    const empty = createProject({ id: 'e', name: 'E', now: 0 })
    expect(
      withBranding(empty, { watermark: { place: corner, fontUri }, outro })
    ).toBe(empty)
  })

  test('counts the ending in the estimated size', () => {
    const settings = defaultExportSettings(project)
    const plain = estimateExportBytes(project, settings)

    expect(estimateExportBytes(project, { ...settings, outro: true })).toBe(
      plain * 1.5
    )
  })
})
