import { describe, expect, test } from 'bun:test'
import { addAudioClip, trimAudioClip } from './audio.ts'
import { setClipSpeed } from './clip-timing.ts'
import { toEngineTimeline } from './engine.ts'
import { fitFades, setAudioClipFades, setClipFades } from './fades.ts'
import { audioAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { splitClip, trimClip } from './timeline.ts'
import { setTransition } from './transitions.ts'

const withSong = () =>
  addAudioClip(
    projectWith(videoAsset('a', 4_000_000)),
    audioAsset('song', 10_000_000),
    'music',
    0
  )

describe('setClipFades', () => {
  test('sets the fade in and fade out of a clip', () => {
    const project = setClipFades(
      projectWith(videoAsset('a', 4_000_000)),
      'clip-a',
      {
        fadeInUs: 500_000,
        fadeOutUs: 1_000_000,
      }
    )

    expect(project.clips[0]).toMatchObject({
      fadeInUs: 500_000,
      fadeOutUs: 1_000_000,
    })
  })

  test('keeps both fades inside the clip', () => {
    const project = setClipFades(
      projectWith(videoAsset('a', 2_000_000)),
      'clip-a',
      {
        fadeInUs: 1_500_000,
        fadeOutUs: 1_500_000,
      }
    )

    expect(project.clips[0]).toMatchObject({
      fadeInUs: 1_500_000,
      fadeOutUs: 500_000,
    })
  })

  test('returns the same project when nothing changes', () => {
    const project = projectWith(videoAsset('a', 2_000_000))

    expect(setClipFades(project, 'clip-a', { fadeInUs: 0, fadeOutUs: 0 })).toBe(
      project
    )
    expect(
      setClipFades(project, 'missing', { fadeInUs: 1, fadeOutUs: 1 })
    ).toBe(project)
  })

  test('splitting keeps the outer fades only', () => {
    const faded = setClipFades(
      projectWith(videoAsset('a', 4_000_000)),
      'clip-a',
      {
        fadeInUs: 500_000,
        fadeOutUs: 500_000,
      }
    )

    const project = splitClip(faded, 2_000_000, 'clip-a2')

    expect(
      project.clips.map((clip) => [clip.fadeInUs, clip.fadeOutUs])
    ).toEqual([
      [500_000, 0],
      [0, 500_000],
    ])
  })
})

describe('setAudioClipFades', () => {
  test('sets the fades of an audio clip', () => {
    const project = setAudioClipFades(withSong(), 'music', {
      fadeInUs: 2_000_000,
      fadeOutUs: 3_000_000,
    })

    expect(project.audioClips[0]).toMatchObject({
      fadeInUs: 2_000_000,
      fadeOutUs: 3_000_000,
    })
  })

  test('returns the same project for an unknown clip', () => {
    const project = withSong()

    expect(
      setAudioClipFades(project, 'missing', { fadeInUs: 1, fadeOutUs: 1 })
    ).toBe(project)
  })
})

describe('fitFades', () => {
  test('rounds and clamps negative fades to zero', () => {
    expect(fitFades({ fadeInUs: -5, fadeOutUs: 200.6 }, 1_000_000)).toEqual({
      fadeInUs: 0,
      fadeOutUs: 201,
    })
  })

  test('fades never overlap the crossfades of the transitions', () => {
    const fades = fitFades(
      { fadeInUs: 3_000_000, fadeOutUs: 3_000_000 },
      4_000_000,
      {
        inUs: 1_000_000,
        outUs: 1_500_000,
      }
    )

    expect(fades).toEqual({ fadeInUs: 2_500_000, fadeOutUs: 1_500_000 })
  })
})

describe('engine fades', () => {
  test('the engine gets fades that fit the trimmed clip', () => {
    const faded = setClipFades(
      projectWith(videoAsset('a', 4_000_000)),
      'clip-a',
      {
        fadeInUs: 1_000_000,
        fadeOutUs: 2_000_000,
      }
    )

    const segment = toEngineTimeline(
      trimClip(faded, 'clip-a', 'end', -2_000_000)
    ).segments[0]

    expect(segment).toMatchObject({ fadeInUs: 1_000_000, fadeOutUs: 1_000_000 })
  })

  test('fades of a sped-up clip fit its timeline length', () => {
    const project = setClipFades(
      setClipSpeed(projectWith(videoAsset('a', 5_000_000)), 'clip-a', 4),
      'clip-a',
      { fadeInUs: 0, fadeOutUs: 4_000_000 }
    )

    expect(project.clips[0]?.fadeOutUs).toBe(1_250_000)
    expect(toEngineTimeline(project).segments[0]).toMatchObject({
      fadeOutUs: 1_250_000,
    })
  })

  test('a fade set before speeding up is clamped for the engine', () => {
    const project = setClipSpeed(
      setClipFades(projectWith(videoAsset('a', 5_000_000)), 'clip-a', {
        fadeInUs: 0,
        fadeOutUs: 4_000_000,
      }),
      'clip-a',
      4
    )

    expect(toEngineTimeline(project).segments[0]?.fadeOutUs).toBe(1_250_000)
  })

  test('the engine fades and crossfades of a clip never overlap', () => {
    const project = setTransition(
      setClipFades(
        projectWith(videoAsset('a', 4_000_000), videoAsset('b', 4_000_000)),
        'clip-b',
        { fadeInUs: 0, fadeOutUs: 3_800_000 }
      ),
      'clip-a',
      { kind: 'dissolve', durationUs: 1_000_000 }
    )

    expect(toEngineTimeline(project).segments[1]).toMatchObject({
      fadeInUs: 0,
      fadeOutUs: 3_000_000,
    })
  })

  test('audio fades fit the part that plays before the video ends', () => {
    const project = setAudioClipFades(
      trimAudioClip(withSong(), 'music', 'end', 0),
      'music',
      { fadeInUs: 1_000_000, fadeOutUs: 5_000_000 }
    )

    expect(toEngineTimeline(project).audio[0]).toMatchObject({
      outUs: 4_000_000,
      fadeInUs: 1_000_000,
      fadeOutUs: 3_000_000,
    })
  })
})
