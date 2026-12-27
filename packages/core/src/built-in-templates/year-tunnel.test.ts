import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { toEngineTimeline } from '../engine.ts'
import { videoAsset } from '../fixtures.test-support.ts'
import { type Asset, type Overlay, Project } from '../project.ts'
import { projectFromTemplate, setSlotStart } from '../template.ts'
import { projectEndUs } from '../timeline.ts'
import {
  addStills,
  arrangePicks,
  assignPicks,
  MAX_TUNNEL_PICKS,
  maxPicksOf,
  missingShots,
  syncNestedLayers,
  templateForPicks,
  templateSong,
  yearTunnelTemplate,
} from './index.ts'
import { tunnelScene } from './tunnel-layers.ts'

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
  song: { uri: 'file:///song.m4a', durationUs: 14_000_000 },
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
      missingShots(arranged).flatMap(({ shots }) =>
        shots.map(({ id, width, height }) => ({
          ...photo,
          id,
          uri: `file:///${id}.jpg`,
          width,
          height,
        }))
      )
    )
  )
}

const flown = (project: Project) => tunnelScene(project).project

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
    const layers = flown(project).overlays
    const playing = moments.map(
      (timeUs) =>
        layers.filter(
          (overlay) =>
            overlay.startUs <= timeUs &&
            timeUs < endOf(overlay) &&
            project.assets[overlay.assetId]?.kind === 'video'
        ).length
    )
    expect(Math.max(...playing)).toBe(most)
  })

  test('keeps the videos in two lanes, below every picture', () => {
    const { overlays, assets } = flown(made([photo, ...videos(19)]))
    const kinds = overlays.map(({ assetId }) => assets[assetId]?.kind)
    expect(kinds.lastIndexOf('video')).toBeLessThan(kinds.indexOf('image'))
    const starts = overlays
      .slice(0, kinds.indexOf('image'))
      .map((overlay) => overlay.startUs)
    expect(
      starts.filter((startUs, index) => startUs < (starts[index - 1] ?? 0))
    ).toHaveLength(1)
  })

  test('shows every pick', () => {
    const project = made([...videos(19), photo])
    const shown = flown(project).overlays.map(({ assetId }) => assetId)
    project.clips
      .slice(1)
      .forEach(({ assetId }) =>
        expect(shown.some((id) => id.startsWith(`${assetId}-shot-`))).toBe(true)
      )
  })

  test('moves every far video and hands it over where the near one starts', () => {
    const { project, runs } = tunnelScene(made(videos(20)))
    const far = project.overlays.filter(
      ({ id, outUs }) => /^tunnel-(still|swap)-/.test(id) && outUs > 200_000
    )
    far.forEach(({ id }) =>
      expect(new Set(runs.get(id)).size).toBeGreaterThan(1)
    )
    project.overlays
      .filter(({ id }) => id.startsWith('tunnel-video-'))
      .forEach(({ id, assetId, inUs }) => {
        const exitUs = id.split('-')[2] ?? ''
        const last =
          runs.get(`tunnel-swap-${exitUs}`)?.at(-1) ??
          runs.get(`tunnel-still-${exitUs}`)?.at(-1)
        expect(last).toStartWith(`${assetId}-shot-${inUs}-`)
      })
  })

  test('keeps few enough pictures for a cheap phone', () => {
    ;[7, 13, 20].forEach((count) => {
      const project = made(videos(count))
      expect(missingShots(project)).toEqual([])
      expect(Object.keys(project.assets).length).toBeLessThan(260)
      expect(toEngineTimeline(project).overlays.length).toBeLessThan(200)
    })
  })

  test('shows the still of a project made before its videos moved', () => {
    const project = made(videos(8))
    const old = {
      ...project,
      assets: Object.fromEntries(
        Object.entries(project.assets).filter(([id]) => !id.includes('-shot-'))
      ),
    }
    const layers = flown(
      addStills(
        old,
        videos(8).map((video) => ({ ...photo, id: `${video.id}-still` }))
      )
    ).overlays
    expect(layers.some(({ assetId }) => assetId === 'video-3-still')).toBe(true)
  })

  test('flies every card out of the frame', () => {
    const project = made([...videos(8), photo])
    const last = Map.groupBy(
      flown(project).overlays,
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
    const used = flown(moved).overlays.filter(
      ({ assetId }) => assetId === 'video-2'
    )
    expect(used.length).toBeGreaterThan(0)
    used.forEach(({ inUs }) => expect(inUs).toBe(1_000_000))
  })

  test('repeats a video that is shorter than its flight', () => {
    const project = flown(made(videos(20, 800_000)))
    const videosInFlight = project.overlays.filter(({ id }) =>
      id.startsWith('tunnel-video-')
    )
    const exit = videosInFlight[0]?.id.split('-')[2]
    const flight = videosInFlight.filter(({ id }) =>
      id.startsWith(`tunnel-video-${exit}-`)
    )
    expect(flight.length).toBeGreaterThan(1)
    videosInFlight.forEach(({ outUs }) =>
      expect(outUs).toBeLessThanOrEqual(800_000)
    )
    const last = flight.reduce((previous, piece) => {
      expect(piece.assetId).toBe(previous.assetId)
      expect(piece.startUs).toBe(endOf(previous))
      return piece
    })
    expect(endOf(last)).toBe(Number(exit))
    expect(Schema.is(Project)(project)).toBe(true)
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
