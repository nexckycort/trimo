import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { setCanvasRatio } from './canvas.ts'
import { toEngineTimeline } from './engine.ts'
import {
  OUTRO_US,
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

const markAt = (watermark: WatermarkPlace) =>
  withBranding(project, { watermark, outro: null }).texts[0]

describe('withBranding', () => {
  test('leaves the project alone when both are off', () => {
    expect(withBranding(project, { watermark: null, outro: null })).toBe(
      project
    )
  })

  test('shows the watermark over the whole video and not over the outro', () => {
    const branded = withBranding(project, { watermark: corner, outro })

    expect(branded.texts).toHaveLength(1)
    expect(branded.texts[0]).toMatchObject({ startUs: 0, endUs: 4_000_000 })
  })

  test('puts the watermark in the chosen corner', () => {
    expect(markAt({ side: 'left', edge: 'top' })).toMatchObject({
      x: 0.11,
      y: 0.05,
    })
    expect(markAt(corner)).toMatchObject({ x: 0.89, y: 0.95 })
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
    expect(withBranding(empty, { watermark: corner, outro })).toBe(empty)
  })

  test('counts the ending in the estimated size', () => {
    const settings = defaultExportSettings(project)
    const plain = estimateExportBytes(project, settings)

    expect(estimateExportBytes(project, { ...settings, outro: true })).toBe(
      plain * 1.5
    )
  })
})
