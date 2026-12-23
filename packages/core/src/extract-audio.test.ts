import { describe, expect, test } from 'bun:test'
import { audioClipEndUs, setClipVolume } from './audio.ts'
import { setClipSpeed } from './clip-timing.ts'
import { toEngineTimeline } from './engine.ts'
import { canExtractAudio, extractClipAudio } from './extract-audio.ts'
import { setClipFades } from './fades.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { trimClip } from './timeline.ts'

const twoClips = () =>
  trimClip(
    projectWith(videoAsset('a', 2_000_000), videoAsset('b', 5_000_000)),
    'clip-b',
    'start',
    1_000_000
  )

describe('extractClipAudio', () => {
  test('moves the clip audio to an audio clip at the same place', () => {
    const project = extractClipAudio(twoClips(), 'clip-b', 'voice')

    expect(project.audioClips).toEqual([
      {
        id: 'voice',
        assetId: 'b',
        startUs: 2_000_000,
        inUs: 1_000_000,
        outUs: 5_000_000,
        volume: 1,
        fadeInUs: 0,
        fadeOutUs: 0,
        track: 0,
        voice: true,
      },
    ])
    expect(project.clips.find((clip) => clip.id === 'clip-b')?.volume).toBe(0)
  })

  test('keeps the clip volume and fades', () => {
    const base = setClipFades(
      setClipVolume(twoClips(), 'clip-b', 0.4),
      'clip-b',
      { fadeInUs: 300_000, fadeOutUs: 600_000 }
    )

    const extracted = extractClipAudio(base, 'clip-b', 'voice').audioClips[0]

    expect(extracted).toMatchObject({
      volume: 0.4,
      fadeInUs: 300_000,
      fadeOutUs: 600_000,
    })
  })

  test('the engine plays the extracted audio from the video file', () => {
    const project = extractClipAudio(twoClips(), 'clip-b', 'voice')

    expect(toEngineTimeline(project).audio).toMatchObject([
      { id: 'voice', uri: 'file:///media/b.mp4', startUs: 2_000_000 },
    ])
  })

  test('does nothing for photos, muted clips or unknown clips', () => {
    const photo = projectWith(imageAsset('p'))
    const muted = setClipVolume(twoClips(), 'clip-a', 0)

    expect(canExtractAudio(photo, 'clip-p')).toBe(false)
    expect(extractClipAudio(photo, 'clip-p', 'voice')).toBe(photo)
    expect(extractClipAudio(muted, 'clip-a', 'voice')).toBe(muted)
    expect(extractClipAudio(muted, 'missing', 'voice')).toBe(muted)
  })

  test('a sped clip gives audio at the same speed and length', () => {
    const fast = setClipSpeed(
      projectWith(videoAsset('a', 4_000_000)),
      'clip-a',
      2
    )
    const project = extractClipAudio(fast, 'clip-a', 'x')

    expect(project.audioClips).toMatchObject([
      { inUs: 0, outUs: 4_000_000, speed: 2 },
    ])
    expect(project.audioClips.map(audioClipEndUs)).toEqual([2_000_000])
  })

  test('does nothing for reversed clips', () => {
    const project = projectWith(videoAsset('a', 4_000_000))
    const reversed = {
      ...project,
      clips: project.clips.map((clip) => ({
        ...clip,
        reversed: { assetId: 'r', inUs: 0, outUs: 4_000_000 },
      })),
    }

    expect(extractClipAudio(reversed, 'clip-a', 'x')).toBe(reversed)
  })
})
