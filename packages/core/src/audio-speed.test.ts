import { describe, expect, test } from 'bun:test'
import { voiceRangesOf } from './audio-cleanup.ts'
import {
  addAudioClip,
  audioClipEndUs,
  moveAudioClip,
  setAudioClipSpeed,
  splitAudioClip,
  trimAudioClip,
} from './audio.ts'
import { toEngineTimeline } from './engine.ts'
import { setAudioClipFades } from './fades.ts'
import { audioAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { beatTimesOnTimeline } from './markers.ts'
import {
  decodeProject,
  decodeProjectSummary,
  encodeProject,
} from './project-file.ts'
import type { AudioClip, Project } from './project.ts'
import { projectEndUs } from './timeline.ts'

const withSong = (durationUs = 8_000_000, videoUs = 20_000_000, atUs = 0) =>
  addAudioClip(
    projectWith(videoAsset('a', videoUs)),
    audioAsset('song', durationUs),
    'music',
    atUs
  )

const clipOf = (project: Project, id = 'music') => {
  const clip = project.audioClips.find((candidate) => candidate.id === id)
  if (!clip) throw new Error(`The project has no audio clip ${id}`)
  return clip
}

const neighbor = (startUs: number, track = 0): AudioClip => ({
  id: `next-${track}`,
  assetId: 'song',
  startUs,
  inUs: 0,
  outUs: 1_000_000,
  volume: 1,
  fadeInUs: 0,
  fadeOutUs: 0,
  track,
})

const withNeighbors = (project: Project, ...clips: AudioClip[]) => ({
  ...project,
  audioClips: [...project.audioClips, ...clips],
})

describe('setAudioClipSpeed', () => {
  test('keeps the start and changes the length', () => {
    const fast = setAudioClipSpeed(
      withSong(8_000_000, 20_000_000, 1_000_000),
      'music',
      2
    )

    expect(clipOf(fast)).toMatchObject({
      startUs: 1_000_000,
      inUs: 0,
      outUs: 8_000_000,
      speed: 2,
    })
    expect(audioClipEndUs(clipOf(fast))).toBe(5_000_000)
    expect(audioClipEndUs(clipOf(setAudioClipSpeed(fast, 'music', 0.5)))).toBe(
      17_000_000
    )
  })

  test('normal speed is stored as no speed at all', () => {
    const project = withSong()
    const back = setAudioClipSpeed(
      setAudioClipSpeed(project, 'music', 2),
      'music',
      1
    )

    expect(back.audioClips).toEqual(project.audioClips)
    expect(setAudioClipSpeed(project, 'music', 1)).toBe(project)
    expect(setAudioClipSpeed(project, 'missing', 2)).toBe(project)
  })

  test('the speed stays within its limits and leaves a usable clip', () => {
    expect(clipOf(setAudioClipSpeed(withSong(), 'music', 50)).speed).toBe(10)
    expect(clipOf(setAudioClipSpeed(withSong(), 'music', 0.01)).speed).toBe(0.1)
    expect(clipOf(setAudioClipSpeed(withSong(500_000), 'music', 9)).speed).toBe(
      5
    )
  })

  test('a clip that grows into the next one moves to a free track', () => {
    const project = withNeighbors(withSong(), neighbor(8_000_000))
    const slow = setAudioClipSpeed(project, 'music', 0.5)

    expect(clipOf(slow)).toMatchObject({ speed: 0.5, track: 1, startUs: 0 })
  })

  test('with no free track it slows down only up to the next clip', () => {
    const project = withNeighbors(
      withSong(),
      neighbor(10_000_000, 0),
      neighbor(1_000_000, 1),
      neighbor(1_000_000, 2)
    )
    const slow = setAudioClipSpeed(project, 'music', 0.5)

    expect(clipOf(slow)).toMatchObject({ speed: 0.8, track: 0 })
    expect(audioClipEndUs(clipOf(slow))).toBe(10_000_000)
  })

  test('with no room at all it does nothing', () => {
    const project = withNeighbors(
      withSong(),
      neighbor(8_000_000, 0),
      neighbor(1_000_000, 1),
      neighbor(1_000_000, 2)
    )

    expect(setAudioClipSpeed(project, 'music', 0.5)).toBe(project)
  })
})

const sped = (speed: number) => setAudioClipSpeed(withSong(), 'music', speed)

describe('a sped audio clip', () => {
  test('splits at the right source time and keeps the speed on both halves', () => {
    const split = splitAudioClip(sped(2), 'music', 1_000_000, 'tail')

    expect(clipOf(split)).toMatchObject({
      inUs: 0,
      outUs: 2_000_000,
      speed: 2,
    })
    expect(clipOf(split, 'tail')).toMatchObject({
      startUs: 1_000_000,
      inUs: 2_000_000,
      outUs: 8_000_000,
      speed: 2,
    })
    expect(audioClipEndUs(clipOf(split, 'tail'))).toBe(4_000_000)
  })

  test('cannot be split closer to an edge than the shortest clip', () => {
    const project = sped(2)

    expect(splitAudioClip(project, 'music', 3_950_000, 'tail')).toBe(project)
  })

  test('split halves never overlap each other or the clip after them', () => {
    const speeds = [0.1, 0.3, 0.7, 1.1, 1.3, 3, 7]
    const offsets = [100_001, 123_457, 333_333, 700_007]
    speeds.forEach((speed) =>
      offsets.forEach((offset) => {
        const project = sped(speed)
        const split = splitAudioClip(project, 'music', offset, 'tail')

        expect(audioClipEndUs(clipOf(split))).toBe(
          clipOf(split, 'tail').startUs
        )
        expect(audioClipEndUs(clipOf(split, 'tail'))).toBeLessThanOrEqual(
          audioClipEndUs(clipOf(project))
        )
      })
    )
  })

  test('trims in timeline time within the source scaled by speed', () => {
    const fast = sped(2)
    const shorter = trimAudioClip(fast, 'music', 'end', -1_000_000)

    expect(clipOf(shorter).outUs).toBe(6_000_000)
    expect(
      clipOf(trimAudioClip(shorter, 'music', 'end', 9_000_000)).outUs
    ).toBe(8_000_000)

    const later = trimAudioClip(fast, 'music', 'start', 500_000)
    expect(clipOf(later)).toMatchObject({ startUs: 500_000, inUs: 1_000_000 })
    expect(
      clipOf(trimAudioClip(later, 'music', 'start', -9_000_000))
    ).toMatchObject({ startUs: 0, inUs: 0 })
  })

  test('grows up to the next clip and no further', () => {
    const speeds = [0.3, 0.7, 1.1, 1.3, 3]
    speeds.forEach((speed) => {
      const original = sped(speed)
      const limitUs = audioClipEndUs(clipOf(original)) - 250_000
      const project = withNeighbors(
        trimAudioClip(original, 'music', 'end', -500_000),
        neighbor(limitUs)
      )
      const grown = trimAudioClip(project, 'music', 'end', 60_000_000)
      const endUs = audioClipEndUs(clipOf(grown))
      expect(endUs).toBeLessThanOrEqual(limitUs)
      expect(endUs).toBeGreaterThan(limitUs - Math.ceil(1 / speed))
    })
  })

  test('moves with its sped length', () => {
    const project = withNeighbors(sped(2), neighbor(10_000_000))

    expect(clipOf(moveAudioClip(project, 'music', 6_000_000)).track).toBe(0)
    expect(clipOf(moveAudioClip(project, 'music', 6_000_001)).track).toBe(1)
  })

  test('fades fit inside its sped length', () => {
    const faded = setAudioClipFades(sped(4), 'music', {
      fadeInUs: 5_000_000,
      fadeOutUs: 5_000_000,
    })

    expect(clipOf(faded)).toMatchObject({ fadeInUs: 2_000_000, fadeOutUs: 0 })
  })

  test('counts its sped length towards the end of the project', () => {
    const long = withSong(8_000_000, 4_000_000)

    expect(projectEndUs(long)).toBe(8_000_000)
    expect(projectEndUs(setAudioClipSpeed(long, 'music', 0.5))).toBe(16_000_000)
    expect(projectEndUs(setAudioClipSpeed(long, 'music', 2))).toBe(4_000_000)
  })

  test('puts beats and voices where they are heard', () => {
    const project = sped(2)
    const voiced = {
      ...project,
      audioClips: project.audioClips.map((clip) => ({
        ...clip,
        voice: true,
      })),
      voiceActivity: {
        song: {
          fromUs: 0,
          toUs: 8_000_000,
          ranges: [{ startUs: 2_000_000, endUs: 4_000_000 }],
        },
      },
    }

    expect(beatTimesOnTimeline(clipOf(project), [4_000_000])).toEqual([
      2_000_000,
    ])
    expect(voiceRangesOf(voiced)).toEqual([
      { startUs: 1_000_000, endUs: 2_000_000 },
    ])
  })
})

const audioOf = (project: Project) => toEngineTimeline(project).audio[0]

describe('engine timeline', () => {
  test('carries the speed, 1 when the clip has none', () => {
    expect(audioOf(withSong())?.speed).toBe(1)
    expect(audioOf(setAudioClipSpeed(withSong(), 'music', 1.5))?.speed).toBe(
      1.5
    )
  })

  test('cuts a sped clip at the end of the project in source time', () => {
    const cut = setAudioClipSpeed(
      withSong(8_000_001, 3_000_000, 1_000_000),
      'music',
      2
    )
    expect(clipOf(cut).outUs).toBe(8_000_001)
    expect(projectEndUs(cut)).toBe(5_000_000)
    expect(audioOf(cut)).toMatchObject({ outUs: 8_000_000, speed: 2 })
  })

  test('fits fades to the sped length', () => {
    const faded = setAudioClipFades(withSong(), 'music', {
      fadeInUs: 3_000_000,
      fadeOutUs: 3_000_000,
    })

    expect(audioOf(setAudioClipSpeed(faded, 'music', 2))).toMatchObject({
      fadeInUs: 3_000_000,
      fadeOutUs: 1_000_000,
    })
  })
})

describe('project files', () => {
  test('a clip speed round-trips', () => {
    const project = setAudioClipSpeed(withSong(), 'music', 1.5)

    expect(decodeProject(encodeProject(project))).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
  })

  test('a file without clip speed still opens', () => {
    const project = withSong()

    expect(encodeProject(project)).not.toContain('"speed":null')
    expect(decodeProject(encodeProject(project))).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
    expect(clipOf(project)).not.toHaveProperty('speed')
  })

  test('the project list counts the sped length', () => {
    const slow = setAudioClipSpeed(withSong(8_000_000, 4_000_000), 'music', 0.5)
    const decoded = decodeProjectSummary(encodeProject(slow))

    expect(decoded._tag === 'Ok' && projectEndUs(decoded.summary)).toBe(
      16_000_000
    )
  })

  test('a speed out of range is corrupt', () => {
    const project = withSong()
    const json = JSON.stringify({
      ...project,
      audioClips: [{ ...clipOf(project), speed: 20 }],
    })

    expect(decodeProject(json)._tag).toBe('Corrupt')
  })
})
