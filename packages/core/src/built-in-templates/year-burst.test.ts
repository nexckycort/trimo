import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { toEngineTimeline } from '../engine.ts'
import { videoAsset } from '../fixtures.test-support.ts'
import { type Asset, type Overlay, Project } from '../project.ts'
import { projectFromTemplate } from '../template.ts'
import {
  addStills,
  arrangePicks,
  assignPicks,
  hasBackdrop,
  maxPicksOf,
  missingStills,
  syncNestedLayers,
  templateForPicks,
  yearBurstTemplate,
} from './index.ts'

const picture = (width: number, height: number) => ({
  uri: 'file:///picture.png',
  width,
  height,
})
const template = yearBurstTemplate({
  name: 'Burst',
  words: {
    season: 'winter',
    hours: 'hours',
    home: ['days', 'home', 'phone'],
    document: 'document',
    night: ['night', 'walks', 'friends'],
    summit: 'top',
    beauty: ['beauty', 'documenting'],
    family: ['days', 'family'],
  },
  sample: picture(2560, 1440),
  shade: picture(480, 270),
  vignette: picture(480, 270),
})

const videos = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ...videoAsset(`video-${index}`, 9_000_000),
    width: index % 2 ? 1080 : 1920,
    height: index % 2 ? 1920 : 1080,
  }))

const made = (picks: readonly Asset[]) => {
  const all = assignPicks(template, picks)
  const project = projectFromTemplate(templateForPicks(template, all), all, {
    id: 'p1',
    name: 'Mine',
    now: 1,
  })
  if (!project) throw new Error('The picks do not fit')
  const arranged = arrangePicks(project)
  return syncNestedLayers(
    addStills(
      arranged,
      missingStills(arranged).map(({ asset, stillId }) => ({
        ...asset,
        id: stillId,
        kind: 'image',
        durationUs: 0,
      }))
    )
  )
}

const layersOf = (project: Project, kind: string) =>
  project.overlays.filter(({ id }) => id.startsWith(`burst-${kind}-`))
const endOf = (overlay: Overlay) =>
  overlay.startUs + overlay.outUs - overlay.inUs

describe('year burst', () => {
  test.each([1, 7, 13, 20, 24])('lasts 14 seconds with %d picks', (count) => {
    const project = made(videos(count))
    expect(project.clips).toHaveLength(Math.min(20, Math.max(7, count)))
    expect(toEngineTimeline(project).durationUs).toBe(14_000_000)
    expect(Schema.is(Project)(project)).toBe(true)
    expect(hasBackdrop(project)).toBe(true)
  })

  test('takes twenty picks at most', () => {
    expect(maxPicksOf(template)).toBe(20)
    expect(Schema.is(Project)(template.project)).toBe(true)
  })

  test('only plays the background', () => {
    const project = made(videos(20))
    const timeline = toEngineTimeline(project)
    expect(new Set(timeline.segments.map(({ uri }) => uri)).size).toBe(1)
    expect(timeline.overlays.every(({ kind }) => kind === 'image')).toBe(true)
  })

  test('ends the cards where the flashes start and leaves no gap', () => {
    const project = made(videos(12))
    const flashes = layersOf(project, 'flash')
    const starts = flashes.map(({ startUs }) => startUs)
    expect(Math.max(...layersOf(project, 'card').map(endOf))).toBe(
      starts[0] ?? 0
    )
    expect(flashes.map(endOf)).toEqual([...starts.slice(1), 14_000_000])
  })

  test.each([7, 20])('never flashes a pick twice in a row with %d', (count) => {
    const flashes = layersOf(made(videos(count)), 'flash')
    flashes
      .slice(1)
      .forEach(({ assetId }, index) =>
        expect(assetId).not.toBe(flashes[index]?.assetId ?? '')
      )
    expect(new Set(flashes.map(({ assetId }) => assetId)).size).toBe(count - 1)
  })

  test('fills the frame with the part of the picture the user framed', () => {
    const project = made(videos(8))
    const framed = syncNestedLayers({
      ...project,
      clips: project.clips.map((clip, index) =>
        index === 1
          ? { ...clip, crop: { left: 0.5, top: 0, right: 0, bottom: 0.5 } }
          : clip
      ),
    })
    expect(layersOf(framed, 'flash')[0]?.transform).toMatchObject({
      x: 0,
      y: 1,
      scale: 2,
    })
  })
})
