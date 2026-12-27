import { describe, expect, test } from 'bun:test'
import {
  addAudioClip,
  audioTrackCount,
  audioTrimRangeUs,
  deleteAudioClip,
  moveAudioClip,
  setAudioTrackMuted,
  splitAudioClip,
  trimAudioClip,
} from './audio.ts'
import { toEngineTimeline } from './engine.ts'
import { defaultExportSettings, toExportRequest } from './export.ts'
import { extractClipAudio } from './extract-audio.ts'
import { audioAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { laneLayout } from './lane-rows.ts'
import { decodeProject } from './project-file.ts'
import type { Project } from './project.ts'
import { decodeTemplate } from './template-file.ts'
import { createTemplate } from './template.ts'

const song = audioAsset('song', 10_000_000)

const withClips = (...starts: number[]) =>
  starts.reduce(
    (project, startUs, index) =>
      addAudioClip(project, song, `s${index}`, startUs),
    projectWith(videoAsset('a', 30_000_000))
  )

const tracksOf = (project: Project) =>
  Object.fromEntries(project.audioClips.map((clip) => [clip.id, clip.track]))

const clipOf = (project: Project, id: string) => {
  const clip = project.audioClips.find((candidate) => candidate.id === id)
  if (!clip) throw new Error(`The project has no audio clip ${id}`)
  return clip
}

const v2Fixture = () =>
  Bun.file(
    new URL('../fixtures/projects/v2/three-audio-rows.json', import.meta.url)
  ).text()

describe('the version 3 migration', () => {
  test('assigns each audio clip the row it was drawn on before', async () => {
    const decoded = decodeProject(await v2Fixture())

    expect(decoded._tag).toBe('Ok')
    if (decoded._tag !== 'Ok') return
    expect(decoded.migratedFrom).toBe(2)
    expect(decoded.project.version).toBe(6)
    expect(decoded.project.audioTracks).toEqual([])
    expect(tracksOf(decoded.project)).toEqual({
      music: 0,
      voice: 1,
      sfx: 2,
      late: 0,
      crowded: 2,
    })
    expect(decoded.project.audioClips[1]).toEqual({
      id: 'voice',
      assetId: 'song',
      startUs: 2_000_000,
      inUs: 0,
      outUs: 4_000_000,
      volume: 0.8,
      fadeInUs: 0,
      fadeOutUs: 0,
      track: 1,
    })
  })

  test('a migrated project lays out the same rows', async () => {
    const decoded = decodeProject(await v2Fixture())
    if (decoded._tag !== 'Ok') throw new Error('The fixture did not decode')

    expect(
      laneLayout(decoded.project, {
        overlayTop: 0,
        overlayHeight: 10,
        audioHeight: 10,
        filterHeight: 10,
        textHeight: 10,
        laneGap: 0,
        rowGap: 0,
        bottomPadding: 0,
      }).audioRows
    ).toEqual([0, 1, 2, 0, 2])
  })

  test('a template with an older project gets its audio tracks too', async () => {
    const template = createTemplate(projectWith(), {
      id: 't',
      name: 'Intro',
      now: 1,
    })
    const project = JSON.parse(await v2Fixture())

    const decoded = decodeTemplate(JSON.stringify({ ...template, project }))

    expect(decoded._tag).toBe('Ok')
    if (decoded._tag !== 'Ok') return
    expect(tracksOf(decoded.template.project).crowded).toBe(2)
  })
})

describe('placing audio on tracks', () => {
  test('new audio goes to the first track free at that time', () => {
    const project = withClips(0, 2_000_000, 10_000_000, 11_000_000)

    expect(tracksOf(project)).toEqual({ s0: 0, s1: 1, s2: 0, s3: 2 })
  })

  test('when every track is busy, new audio joins the one that frees first', () => {
    const project = addAudioClip(
      withClips(0, 1_000_000, 2_000_000),
      song,
      'extra',
      3_000_000
    )

    expect(tracksOf(project).extra).toBe(0)
  })

  test('extracted audio lands on a free track', () => {
    const project = extractClipAudio(withClips(0), 'clip-a', 'voice')

    expect(tracksOf(project).voice).toBe(1)
  })

  test('both halves of a split stay on the track', () => {
    const project = splitAudioClip(withClips(0, 0), 's1', 4_000_000, 'second')

    expect(tracksOf(project)).toEqual({ s0: 0, s1: 1, second: 1 })
  })
})

describe('moving audio between tracks', () => {
  test('moves to a free spot on another track', () => {
    const project = moveAudioClip(withClips(0, 0), 's1', 12_000_000, 0)

    expect(tracksOf(project)).toEqual({ s0: 0, s1: 0 })
    expect(project.audioClips[1]?.startUs).toBe(12_000_000)
  })

  test('dropping on an occupied spot goes to the nearest free track', () => {
    const project = withClips(0, 0, 20_000_000)

    expect(tracksOf(moveAudioClip(project, 's2', 5_000_000, 0)).s2).toBe(2)
    expect(tracksOf(moveAudioClip(project, 's2', 5_000_000, 1)).s2).toBe(2)
  })

  test('dropping below the last track opens a new one', () => {
    const project = moveAudioClip(withClips(0), 's0', 0, 1)

    expect(tracksOf(project).s0).toBe(1)
    expect(audioTrackCount(project)).toBe(2)
  })

  test('with every track busy there, the clip stays where it was', () => {
    const project = withClips(0, 0, 0, 20_000_000)

    expect(moveAudioClip(project, 's3', 1_000_000, 0)).toBe(project)
  })

  test('a move along its own track onto another clip changes track', () => {
    const project = withClips(0, 20_000_000)

    expect(tracksOf(moveAudioClip(project, 's1', 5_000_000)).s1).toBe(1)
  })
})

describe('empty tracks', () => {
  test('emptying a track in the middle keeps the tracks below in place', () => {
    const project = deleteAudioClip(withClips(0, 0, 0), 's1')

    expect(tracksOf(project)).toEqual({ s0: 0, s2: 2 })
    expect(audioTrackCount(project)).toBe(3)
  })

  test('emptying the last track drops it and its state', () => {
    const project = setAudioTrackMuted(withClips(0, 0), 1, true)

    expect(deleteAudioClip(project, 's1').audioTracks).toEqual([
      { muted: false },
    ])
    expect(moveAudioClip(project, 's1', 12_000_000, 0).audioTracks).toEqual([
      { muted: false },
    ])
  })
})

const volumes = (timeline: ReturnType<typeof toEngineTimeline>) =>
  timeline.audio.map((clip) => [clip.id, clip.volume])

describe('muting a track', () => {
  test('mutes one track and leaves the others alone', () => {
    const project = setAudioTrackMuted(withClips(0, 0), 1, true)

    expect(project.audioTracks).toEqual([{ muted: false }, { muted: true }])
    expect(setAudioTrackMuted(project, 1, true)).toBe(project)
    expect(setAudioTrackMuted(project, 1, false).audioTracks).toEqual([
      { muted: false },
      { muted: false },
    ])
  })

  test('the preview and the export get its clips silent', () => {
    const project = setAudioTrackMuted(withClips(0, 0), 1, true)

    expect(volumes(toEngineTimeline(project))).toEqual([
      ['s0', 1],
      ['s1', 0],
    ])
    expect(
      volumes(toExportRequest(project, defaultExportSettings(project)).timeline)
    ).toEqual([
      ['s0', 1],
      ['s1', 0],
    ])
  })
})

describe('trimming on a track', () => {
  test('an edge stops at the next clip on the same track', () => {
    const project = trimAudioClip(
      trimAudioClip(withClips(0, 12_000_000), 's0', 'end', -4_000_000),
      's1',
      'start',
      4_000_000
    )
    const moved = moveAudioClip(project, 's1', 8_000_000)

    expect(audioTrimRangeUs(moved, clipOf(moved, 's0'), 'end').maxUs).toBe(
      2_000_000
    )
    expect(audioTrimRangeUs(moved, clipOf(moved, 's1'), 'start').minUs).toBe(
      -2_000_000
    )
  })

  test('clips on other tracks do not limit a trim', () => {
    const shorter = trimAudioClip(withClips(0, 0), 's1', 'end', -8_000_000)
    const project = trimAudioClip(shorter, 's0', 'start', 4_000_000)
    expect(
      audioTrimRangeUs(project, clipOf(project, 's0'), 'start').minUs
    ).toBe(-4_000_000)
  })
})
