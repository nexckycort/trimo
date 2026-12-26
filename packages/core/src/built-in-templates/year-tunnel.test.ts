import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { toEngineTimeline } from '../engine.ts'
import { videoAsset } from '../fixtures.test-support.ts'
import { type Asset, type Overlay, Project } from '../project.ts'
import { projectFromTemplate, setSlotStart } from '../template.ts'
import {
  addStills,
  arrangePicks,
  assignPicks,
  MAX_TUNNEL_PICKS,
  maxPicksOf,
  missingStills,
  syncNestedLayers,
  templateForPicks,
  yearTunnelTemplate,
} from './index.ts'

const white = (width: number, height: number) => ({
  uri: 'file:///white.png',
  width,
  height,
})
const template = yearTunnelTemplate({
  name: 'Tunnel',
  note: 'next',
  room: { uri: 'file:///room.jpg', width: 2560, height: 1440 },
  whites: { wide: white(64, 36), tall: white(36, 64), square: white(64, 64) },
})

const videos = (count: number, durationUs = 9_000_000) =>
  Array.from({ length: count }, (_, index) => ({
    ...videoAsset(`video-${index}`, durationUs),
    width: index % 2 ? 1080 : 1920,
    height: index % 2 ? 1920 : 1080,
  }))

const photo: Asset = {
  id: 'photo',
  uri: 'file:///photo.jpg',
  kind: 'image',
  durationUs: 0,
  width: 4000,
  height: 3000,
}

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

const endOf = (overlay: Overlay) =>
  overlay.startUs + overlay.outUs - overlay.inUs
const moments = Array.from({ length: 280 }, (_, index) => index * 50_000)
describe('year tunnel', () => {
  test.each([1, 7, 13, 20, 24])('lasts 14 seconds with %d picks', (count) => {
    const project = made(videos(count))
    expect(project.clips).toHaveLength(Math.min(20, Math.max(7, count)))
    expect(toEngineTimeline(project).durationUs).toBe(14_000_000)
    expect(Schema.is(Project)(project)).toBe(true)
  })

  test('takes twenty picks at most', () => {
    expect(maxPicksOf(template)).toBe(MAX_TUNNEL_PICKS)
    expect(Schema.is(Project)(template.project)).toBe(true)
  })

  test('flies the cards over the first pick', () => {
    const project = made(videos(12))
    const timeline = toEngineTimeline(project)
    expect(timeline.segments.map(({ uri }) => uri)).toEqual(
      Array.from({ length: 2 }, () => videos(1)[0]?.uri ?? '')
    )
    expect(timeline.segments[1]?.startUs).toBe(9_000_000)
    expect(timeline.segments[0]?.crop).toEqual(project.clips[0]?.crop)
    expect(timeline.overlays.some(({ uri }) => uri === videos(1)[0]?.uri)).toBe(
      false
    )
  })

  test('keeps a clip added after the end', () => {
    const project = made([photo, ...videos(8)])
    const outro = project.clips[1]
    if (!outro) throw new Error('No clip to repeat')
    const longer = { ...project, clips: [...project.clips, outro] }
    expect(toEngineTimeline(longer).segments).toHaveLength(2)
  })

  test.each([
    ['one over a video', videos(20), 1],
    ['two over a photo', [photo, ...videos(19)], 2],
  ])('plays %s at most', (_, picks, most) => {
    const project = made(picks)
    const playing = moments.map(
      (timeUs) =>
        project.overlays
          .slice(1)
          .filter(
            (overlay) =>
              overlay.startUs <= timeUs &&
              timeUs < endOf(overlay) &&
              project.assets[overlay.assetId]?.kind === 'video'
          ).length
    )
    expect(Math.max(...playing)).toBe(most)
  })

  test('keeps the videos in two lanes, below every picture', () => {
    const { overlays, assets } = made([photo, ...videos(19)])
    const kinds = overlays.slice(1).map(({ assetId }) => assets[assetId]?.kind)
    expect(kinds.lastIndexOf('video')).toBeLessThan(kinds.indexOf('image'))
    const starts = overlays
      .slice(1, kinds.indexOf('image') + 1)
      .map((overlay) => overlay.startUs)
    expect(
      starts.filter((startUs, index) => startUs < (starts[index - 1] ?? 0))
    ).toHaveLength(1)
  })

  test('shows every pick', () => {
    const project = made([...videos(19), photo])
    const shown = new Set(project.overlays.map(({ assetId }) => assetId))
    project.clips
      .slice(1)
      .forEach(({ assetId }) =>
        expect(shown.has(`${assetId}-still`)).toBe(true)
      )
  })

  test('flies every card out of the frame', () => {
    const project = made([...videos(8), photo])
    const last = Map.groupBy(
      project.overlays.slice(1),
      ({ id }) => id.split('-')[2]
    )
    expect(last.size).toBe(38)
    last.forEach((layers) => {
      const end = Math.max(...layers.map(endOf))
      const layer = layers.find((candidate) => endOf(candidate) === end)
      const asset = layer && project.assets[layer.assetId]
      const place = layer?.keyframes.at(-1)?.transform
      if (!asset || !place) throw new Error('A card has no last place')
      const height = (place.scale * asset.height * 16) / asset.width / 9
      const inside =
        Math.abs(place.x - 0.5) < 0.499 + place.scale / 2 &&
        Math.abs(place.y - 0.5) < 0.499 + height / 2
      expect(inside).toBe(false)
    })
  })

  test('starts each video where the user chose', () => {
    const moved = syncNestedLayers(
      setSlotStart(made(videos(8)), 'photo-3', 1_000_000)
    )
    const used = moved.overlays.filter(({ assetId }) => assetId === 'video-2')
    expect(used.length).toBeGreaterThan(0)
    used.forEach(({ inUs }) => expect(inUs).toBe(1_000_000))
  })

  test('repeats a video that is shorter than its flight', () => {
    const project = made(videos(20, 800_000))
    project.overlays
      .filter(({ id }) => id.startsWith('tunnel-video'))
      .forEach(({ outUs }) => expect(outUs).toBeLessThanOrEqual(800_000))
    expect(Schema.is(Project)(project)).toBe(true)
  })
})
