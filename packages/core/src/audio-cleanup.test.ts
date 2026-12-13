import { describe, expect, test } from 'bun:test'
import {
  DEFAULT_DUCK,
  engineDuck,
  mergeRanges,
  missingVoiceWindows,
  setAudioClipDuck,
  setAudioClipEnhanceVoice,
  setAudioClipNoiseReduction,
  setAudioClipVoice,
  setClipEnhanceVoice,
  setClipNoiseReduction,
  setVoiceActivity,
  speechRanges,
  voiceRangesOf,
  voiceWindows,
} from './audio-cleanup.ts'
import { addAudioClip } from './audio.ts'
import { toEngineTimeline } from './engine.ts'
import { audioAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Project } from './project.ts'

const song = audioAsset('song', 10_000_000)
const take = audioAsset('take', 4_000_000)

const WINDOW_US = 10_000

const energies = (parts: readonly (readonly [seconds: number, db: number])[]) =>
  Float32Array.from(
    parts.flatMap(([seconds, db]) =>
      Array.from({ length: Math.round(seconds * 100) }, () => 10 ** (db / 10))
    )
  )

const base = () =>
  addAudioClip(
    addAudioClip(projectWith(videoAsset('a', 6_000_000)), song, 'music', 0),
    take,
    'voice',
    1_000_000
  )

const audioClip = (project: Project, id: string) => {
  const clip = project.audioClips.find((item) => item.id === id)
  if (!clip) throw new Error(`No audio clip ${id}`)
  return clip
}

const ducked = (project: Project) =>
  setAudioClipDuck(setAudioClipVoice(project, 'voice', true), 'music', {})

const spoken = (project: Project) =>
  setVoiceActivity(project, 'take', {
    fromUs: 0,
    toUs: 4_000_000,
    ranges: [
      { startUs: 500_000, endUs: 1_500_000 },
      { startUs: 3_000_000, endUs: 3_500_000 },
    ],
  })

describe('clip cleanup settings', () => {
  test('noise reduction clamps, rounds and drops the key at zero', () => {
    const on = setAudioClipNoiseReduction(base(), 'music', 0.456)
    expect(on.audioClips[0]?.noiseReduction).toBe(0.46)
    expect(
      setAudioClipNoiseReduction(on, 'music', 4).audioClips[0]?.noiseReduction
    ).toBe(1)
    const off = setAudioClipNoiseReduction(on, 'music', 0)
    expect('noiseReduction' in audioClip(off, 'music')).toBe(false)
    expect(off.audioClips[0]).toEqual(base().audioClips[0])
  })

  test('returns the same project when nothing changes', () => {
    const project = base()
    expect(setAudioClipNoiseReduction(project, 'music', 0)).toBe(project)
    expect(setAudioClipEnhanceVoice(project, 'music', false)).toBe(project)
    expect(setAudioClipDuck(project, 'music', null)).toBe(project)
    expect(setAudioClipVoice(project, 'missing', true)).toBe(project)
    const on = setAudioClipNoiseReduction(project, 'music', 0.5)
    expect(setAudioClipNoiseReduction(on, 'music', 0.5)).toBe(on)
  })

  test('main clips carry the same two settings', () => {
    const project = setClipEnhanceVoice(
      setClipNoiseReduction(
        projectWith(videoAsset('a', 1_000_000)),
        'clip-a',
        0.7
      ),
      'clip-a',
      true
    )
    expect(project.clips[0]).toMatchObject({
      noiseReduction: 0.7,
      enhanceVoice: true,
    })
    const segment = toEngineTimeline(project).segments[0]
    expect(segment).toMatchObject({ noiseReduction: 0.7, enhanceVoice: true })
  })

  test('ducking starts from the defaults and fits out-of-range values', () => {
    const on = setAudioClipDuck(base(), 'music', {})
    expect(on.audioClips[0]?.duck).toEqual(DEFAULT_DUCK)
    const fitted = setAudioClipDuck(on, 'music', {
      amountDb: 99,
      attackUs: 1,
      releaseUs: 99_000_000,
    })
    expect(fitted.audioClips[0]?.duck).toEqual({
      amountDb: 30,
      attackUs: 20_000,
      releaseUs: 5_000_000,
    })
    expect(
      'duck' in audioClip(setAudioClipDuck(fitted, 'music', null), 'music')
    ).toBe(false)
  })

  test('splitting keeps the settings on both halves', async () => {
    const { splitAudioClip } = await import('./audio.ts')
    const project = splitAudioClip(
      setAudioClipEnhanceVoice(base(), 'music', true),
      'music',
      4_000_000,
      'second'
    )
    expect(project.audioClips.map((clip) => clip.enhanceVoice)).toEqual([
      true,
      true,
      undefined,
    ])
  })
})

describe('speechRanges', () => {
  test('returns the loud stretches and merges short pauses', () => {
    const measured = {
      fromUs: 1_000_000,
      toUs: 4_000_000,
      windowUs: WINDOW_US,
      energies: energies([
        [0.5, -20],
        [0.2, -70],
        [0.5, -20],
        [1, -70],
        [0.05, -20],
        [0.75, -70],
      ]),
    }
    expect(speechRanges(measured)).toEqual([
      { startUs: 1_000_000, endUs: 2_200_000 },
    ])
  })

  test('a silent window has no speech', () => {
    expect(
      speechRanges({
        fromUs: 0,
        toUs: 1_000_000,
        windowUs: WINDOW_US,
        energies: energies([[1, -80]]),
      })
    ).toEqual([])
  })
})

describe('voice activity on the timeline', () => {
  test('maps source ranges through placement, trim and speed', () => {
    const project = spoken(ducked(base()))
    expect(voiceRangesOf(project)).toEqual([
      { startUs: 1_500_000, endUs: 2_500_000 },
      { startUs: 4_000_000, endUs: 4_500_000 },
    ])
  })

  test('only clips marked as voice, unmuted and audible count', () => {
    const project = spoken(base())
    expect(voiceRangesOf(project)).toEqual([])
    const muted = {
      ...spoken(ducked(base())),
      audioTracks: [{ muted: false }, { muted: true }],
    }
    expect(voiceRangesOf(muted)).toEqual([])
  })

  test('main-track video counts, scaled by its speed', () => {
    const project = setVoiceActivity(
      {
        ...projectWith(videoAsset('a', 6_000_000)),
        clips: projectWith(videoAsset('a', 6_000_000)).clips.map((clip) => ({
          ...clip,
          speed: 2,
        })),
      },
      'a',
      {
        fromUs: 0,
        toUs: 6_000_000,
        ranges: [{ startUs: 2_000_000, endUs: 4_000_000 }],
      }
    )
    expect(voiceRangesOf(project)).toEqual([
      { startUs: 1_000_000, endUs: 2_000_000 },
    ])
    expect(voiceRangesOf({ ...project, mainTrackMuted: true })).toEqual([])
  })

  test('a clip never ducks for itself', () => {
    const project = setAudioClipDuck(
      setAudioClipVoice(spoken(base()), 'voice', true),
      'voice',
      {}
    )
    expect(
      engineDuck(project, audioClip(project, 'voice'), 4_000_000)?.ranges
    ).toEqual([])
  })

  test('mergeRanges joins ranges closer than the gap', () => {
    expect(
      mergeRanges(
        [
          { startUs: 5, endUs: 9 },
          { startUs: 0, endUs: 3 },
          { startUs: 4, endUs: 6 },
        ],
        1
      )
    ).toEqual([{ startUs: 0, endUs: 9 }])
  })
})

describe('analysis windows', () => {
  test('are only requested while some clip ducks', () => {
    const project = setAudioClipVoice(base(), 'voice', true)
    expect(missingVoiceWindows(project)).toEqual([])
    const on = setAudioClipDuck(project, 'music', {})
    expect(missingVoiceWindows(on)).toEqual(voiceWindows(on))
    expect(
      voiceWindows(on)
        .map((window) => window.assetId)
        .sort()
    ).toEqual(['a', 'take'])
  })

  test('stop once the stored window covers the used one', () => {
    const project = spoken(ducked(base()))
    expect(
      missingVoiceWindows(project).map((window) => window.assetId)
    ).toEqual(['a'])
    const trimmed = {
      ...project,
      audioClips: project.audioClips.map((clip) =>
        clip.id === 'voice' ? { ...clip, outUs: 5_000_000 } : clip
      ),
    }
    expect(
      missingVoiceWindows(trimmed).map((window) => window.assetId)
    ).toContain('take')
  })
})

describe('engine timeline', () => {
  test('carries duck ranges clipped to the music and untouched clips stay plain', () => {
    const project = spoken(ducked(base()))
    const { audio } = toEngineTimeline(project)
    expect(audio.find((clip) => clip.id === 'voice')).toMatchObject({
      noiseReduction: 0,
      enhanceVoice: false,
      duck: null,
    })
    expect(audio.find((clip) => clip.id === 'music')?.duck).toEqual({
      ...DEFAULT_DUCK,
      ranges: [
        { startUs: 1_500_000, endUs: 2_500_000 },
        { startUs: 4_000_000, endUs: 4_500_000 },
      ],
    })
  })

  test('a project saved before cleanup existed loads and plays unchanged', () => {
    const project = base()
    const decoded = decodeProject(encodeProject(project))
    expect(decoded._tag).toBe('Ok')
    if (decoded._tag !== 'Ok') return
    expect(decoded.project).toEqual(project)
    expect(toEngineTimeline(decoded.project).audio[0]).toMatchObject({
      noiseReduction: 0,
      enhanceVoice: false,
      duck: null,
    })
  })

  test('the cleanup fields survive a save and load', () => {
    const project = setAudioClipNoiseReduction(
      spoken(ducked(base())),
      'music',
      0.8
    )
    const decoded = decodeProject(encodeProject(project))
    expect(decoded._tag === 'Ok' && decoded.project).toEqual(project)
  })
})
