import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { toEngineTimeline } from '../engine.ts'
import { videoAsset } from '../fixtures.test-support.ts'
import { type Asset, type Overlay, Project } from '../project.ts'
import { projectFromTemplate } from '../template.ts'
import { projectEndUs, pruneAssets } from '../timeline.ts'
import { burstScene } from './burst-layers.ts'
import {
  addStills,
  arrangePicks,
  assignPicks,
  hasBackdrop,
  maxPicksOf,
  missingShots,
  syncNestedLayers,
  templateForPicks,
  templateSong,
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
  shadow: picture(160, 90),
  song: { uri: 'file:///song.m4a', durationUs: 14_000_000 },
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
      missingShots(arranged).flatMap(({ shots }) =>
        shots.map(({ id }) => ({
          ...videoAsset(id, 0),
          uri: `file:///${id}.jpg`,
          kind: 'image' as const,
          width: 512,
          height: 288,
        }))
      )
    )
  )
}

const layersOf = (project: Project, kind: string) =>
  burstScene(project).project.overlays.filter(({ id }) =>
    id.startsWith(`burst-${kind}-`)
  )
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

  test('leaves every phrase on screen long enough to read, one at a time', () => {
    const phrases = template.project.texts
      .filter(({ id }) => id !== 'small-year')
      .map(({ startUs, endUs }) => ({ startUs, endUs }))
    const moments = [
      ...new Map(phrases.map((phrase) => [phrase.startUs, phrase])).values(),
    ]
    expect(moments).toHaveLength(9)
    moments.forEach(({ startUs, endUs }, index) => {
      expect(endUs - startUs).toBeGreaterThanOrEqual(900_000)
      expect(endUs).toBe(moments[index + 1]?.startUs ?? 14_000_000)
    })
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
    const picks = layersOf(made(videos(count)), 'flash').map(
      ({ assetId }) => assetId.split('-shot-')[0]
    )
    picks.slice(1).forEach((pick, index) => expect(pick).not.toBe(picks[index]))
    expect(new Set(picks).size).toBe(count - 1)
  })

  test('moves the video inside every card', () => {
    const { project, runs } = burstScene(made(videos(12)))
    const cards = project.overlays.filter(({ id }) =>
      id.startsWith('burst-card-')
    )
    expect(cards.length).toBeGreaterThan(100)
    cards.forEach((card) => {
      const run = runs.get(card.id) ?? []
      expect(new Set(run).size).toBe(run.length)
      expect(run.length * 100_000).toBeGreaterThanOrEqual(
        Math.floor((endOf(card) - card.startUs) / 100_000) * 100_000
      )
    })
  })

  test('keeps few enough pictures for a cheap phone', () => {
    ;[7, 13, 20].forEach((count) => {
      const project = made(videos(count))
      expect(missingShots(project)).toEqual([])
      expect(Object.keys(project.assets).length).toBeLessThan(230)
      expect(toEngineTimeline(project).overlays.length).toBeLessThan(400)
    })
  })

  test('keeps its shots when the unused media is dropped', () => {
    const project = made(videos(12))
    expect(missingShots(pruneAssets(project))).toEqual([])
  })

  test('takes new shots of the one slot whose framing changes', () => {
    const project = made(videos(8))
    const framed = {
      ...project,
      clips: project.clips.map((clip, index) =>
        index === 1
          ? { ...clip, crop: { left: 0.5, top: 0, right: 0, bottom: 0.5 } }
          : clip
      ),
    }
    const missing = missingShots(framed)
    expect(missing.map(({ asset }) => asset.id)).toEqual([
      project.clips[1]?.assetId ?? '',
    ])
    expect(missing[0]?.shots[0]?.crop.left).toBe(0.5)
  })
})

test('comes with its song, up to the end of the video', () => {
  const project = made(videos(20))
  const song = templateSong(template)!
  expect(project.assets[song.id]).toEqual(song)
  expect(project.audioClips).toHaveLength(1)
  expect(project.audioClips[0]).toMatchObject({
    assetId: song.id,
    outUs: projectEndUs(project),
  })
})
