import { describe, expect, test } from 'bun:test'
import {
  addAudioClip,
  audioClipEndUs,
  duplicateAudioClip,
  setAudioClipVolume,
  trimAudioClip,
} from './audio.ts'
import {
  decodeFavorites,
  encodeFavorites,
  toggleInFavorites,
} from './favorites.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { SOUND_CATEGORIES, SOUND_EFFECTS, soundAsset } from './sound-catalog.ts'
import { MIN_CLIP_US } from './timeline.ts'

const whoosh = soundAsset(SOUND_EFFECTS[4], 'media/sound-whoosh-soft.m4a')
const video = projectWith(videoAsset('a', 10_000_000))

describe('SOUND_EFFECTS', () => {
  test('has at least 20 effects, some in every category', () => {
    expect(SOUND_EFFECTS.length).toBeGreaterThanOrEqual(20)
    SOUND_CATEGORIES.forEach((category) =>
      expect(
        SOUND_EFFECTS.filter((sound) => sound.category === category).length
      ).toBeGreaterThanOrEqual(3)
    )
  })

  test('every effect has its own file and is long enough to edit', async () => {
    const missing = await Promise.all(
      SOUND_EFFECTS.map(async (sound) =>
        (await Bun.file(
          new URL(
            `../../../apps/mobile/assets/sounds/${sound.id}.m4a`,
            import.meta.url
          )
        ).exists())
          ? []
          : [sound.id]
      )
    )
    expect(missing.flat()).toEqual([])
    expect(new Set(SOUND_EFFECTS.map((sound) => sound.id)).size).toBe(
      SOUND_EFFECTS.length
    )
    SOUND_EFFECTS.forEach((sound) =>
      expect(sound.durationUs).toBeGreaterThanOrEqual(MIN_CLIP_US * 2)
    )
  })
})

test('an effect lands at the playhead and leaves the video alone', () => {
  const project = addAudioClip(video, whoosh, 'sfx', 2_000_000)
  expect(project.audioClips[0]).toMatchObject({
    startUs: 2_000_000,
    inUs: 0,
    outUs: 1_030_000,
  })
  expect(project.clips).toBe(video.clips)
})

describe('duplicateAudioClip', () => {
  const edited = setAudioClipVolume(
    trimAudioClip(
      addAudioClip(video, whoosh, 'sfx', 2_000_000),
      'sfx',
      'end',
      -300_000
    ),
    'sfx',
    0.4
  )

  test('puts the copy right after, with the same settings', () => {
    const clips = duplicateAudioClip(edited, 'sfx', 'copy').audioClips
    const source = clips.at(0)
    if (!source) throw new Error('The source clip is gone')
    expect(clips.at(1)).toEqual({
      ...source,
      id: 'copy',
      startUs: audioClipEndUs(source),
    })
  })

  test('uses another track when the space is taken', () => {
    const crowded = addAudioClip(edited, whoosh, 'next', 2_800_000)
    const copy = duplicateAudioClip(crowded, 'sfx', 'copy').audioClips.find(
      (clip) => clip.id === 'copy'
    )
    expect(copy?.track).toBe(1)
  })

  test('returns the same project for a missing clip', () => {
    expect(duplicateAudioClip(edited, 'nope', 'copy')).toBe(edited)
  })
})

test('favorites survive a round trip and toggle', () => {
  const favorites = toggleInFavorites(['ding'], 'pop-soft')
  expect(decodeFavorites(encodeFavorites(favorites))).toEqual([
    'ding',
    'pop-soft',
  ])
  expect(toggleInFavorites(favorites, 'ding')).toEqual(['pop-soft'])
  expect(decodeFavorites('nope')).toEqual([])
})
