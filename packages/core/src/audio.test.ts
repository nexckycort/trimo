import { describe, expect, test } from 'bun:test'
import {
  addAudioClip,
  addVideoAudio,
  audioClipEndUs,
  audioTrimRangeUs,
  deleteAudioClip,
  moveAudioClip,
  setAudioClipVolume,
  setClipVolume,
  setMainTrackMuted,
  splitAudioClip,
  trimAudioClip,
} from './audio.ts'
import { toEngineTimeline } from './engine.ts'
import {
  audioAsset,
  imageAsset,
  projectWith,
  videoAsset,
} from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import {
  insertClips,
  MIN_CLIP_US,
  projectEndUs,
  pruneAssets,
  soundOnlyAssetIds,
} from './timeline.ts'

const song = audioAsset('song', 10_000_000)

const withSong = (atUs = 1_000_000) =>
  addAudioClip(projectWith(videoAsset('a', 5_000_000)), song, 'music', atUs)

const music = (project: ReturnType<typeof withSong>) => {
  const clip = project.audioClips.at(0)
  if (!clip) throw new Error('The project has no audio clip')
  return clip
}

describe('addAudioClip', () => {
  test('places the whole track at the given time at full volume', () => {
    const project = withSong(1_500_000)

    expect(project.assets.song).toBe(song)
    expect(project.audioClips).toEqual([
      {
        id: 'music',
        assetId: 'song',
        startUs: 1_500_000,
        inUs: 0,
        outUs: 10_000_000,
        volume: 1,
        fadeInUs: 0,
        fadeOutUs: 0,
        track: 0,
      },
    ])
  })

  test('puts an overlapping clip on the next free track', () => {
    const project = addAudioClip(withSong(0), song, 'voice', 500_000)

    expect(project.audioClips.map((clip) => [clip.id, clip.track])).toEqual([
      ['music', 0],
      ['voice', 1],
    ])
  })

  test('trims the head of a track placed before the start', () => {
    const clip = music(withSong(-250_000))

    expect(clip.startUs).toBe(0)
    expect(clip.inUs).toBe(250_000)
    expect(clip.outUs).toBe(10_000_000)
  })

  test('keeps at least a clip of a track placed far before the start', () => {
    const clip = music(withSong(-20_000_000))

    expect(clip.inUs).toBe(10_000_000 - MIN_CLIP_US)
  })

  test('ignores assets that are not audio', () => {
    const project = projectWith(videoAsset('a', 5_000_000))

    expect(addAudioClip(project, videoAsset('b', 1_000_000), 'x', 0)).toBe(
      project
    )
  })

  test('ignores tracks shorter than a clip', () => {
    const project = projectWith(videoAsset('a', 5_000_000))

    expect(
      addAudioClip(project, audioAsset('blip', MIN_CLIP_US - 1), 'x', 0)
    ).toBe(project)
  })
})

describe('addVideoAudio', () => {
  const interview = videoAsset('interview', 8_000_000)
  const main = videoAsset('a', 5_000_000)
  const base = projectWith(main)
  const withSound = addVideoAudio(base, interview, 'sound', 1_500_000)

  test('adds the sound of a video as an audio clip, without a picture', () => {
    expect(withSound.clips).toBe(base.clips)
    expect(withSound.overlays).toBe(base.overlays)
    expect(withSound.assets.interview).toBe(interview)
    expect(withSound.audioClips).toEqual([
      {
        id: 'sound',
        assetId: 'interview',
        startUs: 1_500_000,
        inUs: 0,
        outUs: 8_000_000,
        volume: 1,
        fadeInUs: 0,
        fadeOutUs: 0,
        track: 0,
      },
    ])
  })

  test('puts it on a free track next to the music', () => {
    const project = addVideoAudio(withSong(0), interview, 'sound', 500_000)

    expect(project.audioClips.map((clip) => [clip.id, clip.track])).toEqual([
      ['music', 0],
      ['sound', 1],
    ])
  })

  test('ignores an audio file, an image and a video that is too short', () => {
    expect(addVideoAudio(base, song, 'sound', 0)).toBe(base)
    expect(addVideoAudio(base, imageAsset('logo'), 'sound', 0)).toBe(base)
    expect(
      addVideoAudio(base, videoAsset('blip', MIN_CLIP_US - 1), 'sound', 0)
    ).toBe(base)
    expect(addAudioClip(base, interview, 'sound', 0)).toBe(base)
  })

  test('the video is kept, plays as sound and never needs a picture', () => {
    expect(pruneAssets(withSound)).toBe(withSound)
    expect([...soundOnlyAssetIds(withSound)]).toEqual(['interview'])
    expect(projectEndUs(withSound)).toBe(9_500_000)
    const timeline = toEngineTimeline(withSound)
    expect(timeline.segments.map((segment) => segment.uri)).toEqual([main.uri])
    expect(timeline.overlays).toEqual([])
    expect(
      timeline.audio.map((clip) => [clip.uri, clip.startUs, clip.outUs])
    ).toEqual([[interview.uri, 1_500_000, 8_000_000]])
  })

  test('a video that also has a clip still needs its picture', () => {
    const project = addVideoAudio(base, main, 'sound', 0)

    expect(soundOnlyAssetIds(project).size).toBe(0)
  })

  test('survives saving and opening the project', () => {
    const opened = decodeProject(encodeProject(withSound))

    expect(opened).toEqual({
      _tag: 'Ok',
      project: withSound,
      migratedFrom: null,
    })
  })
})

describe('moveAudioClip', () => {
  test('changes where the clip starts', () => {
    expect(music(moveAudioClip(withSong(), 'music', 2_000_000)).startUs).toBe(
      2_000_000
    )
  })

  test('never moves before the start of the timeline', () => {
    expect(music(moveAudioClip(withSong(), 'music', -3_000_000)).startUs).toBe(
      0
    )
  })

  test('can run past the end of the video', () => {
    const clip = music(moveAudioClip(withSong(), 'music', 4_000_000))

    expect(audioClipEndUs(clip)).toBe(14_000_000)
  })

  test('returns the same project when nothing moves', () => {
    const project = withSong(1_000_000)

    expect(moveAudioClip(project, 'music', 1_000_000)).toBe(project)
    expect(moveAudioClip(project, 'missing', 0)).toBe(project)
  })
})

describe('trimAudioClip', () => {
  test('trimming the start moves the start and the source in point together', () => {
    const clip = music(trimAudioClip(withSong(), 'music', 'start', 2_000_000))

    expect([clip.startUs, clip.inUs, clip.outUs]).toEqual([
      3_000_000, 2_000_000, 10_000_000,
    ])
    expect(audioClipEndUs(clip)).toBe(11_000_000)
  })

  test('the start can not go before the source or the timeline start', () => {
    const trimmed = trimAudioClip(withSong(), 'music', 'start', 3_000_000)
    const bySource = music(trimAudioClip(trimmed, 'music', 'start', -9_000_000))
    const early = moveAudioClip(trimmed, 'music', 1_000_000)
    const byTimeline = music(trimAudioClip(early, 'music', 'start', -9_000_000))

    expect([bySource.startUs, bySource.inUs]).toEqual([1_000_000, 0])
    expect([byTimeline.startUs, byTimeline.inUs]).toEqual([0, 2_000_000])
  })

  test('the end can not pass the end of the source', () => {
    const shortened = trimAudioClip(withSong(), 'music', 'end', -4_000_000)
    const clip = music(trimAudioClip(shortened, 'music', 'end', 9_000_000))

    expect(music(shortened).outUs).toBe(6_000_000)
    expect(clip.outUs).toBe(10_000_000)
  })

  test('the end can pass the end of the video up to the end of the source', () => {
    const shortened = trimAudioClip(withSong(0), 'music', 'end', -7_000_000)
    const clip = music(trimAudioClip(shortened, 'music', 'end', 6_000_000))

    expect(audioClipEndUs(music(shortened))).toBe(3_000_000)
    expect(audioClipEndUs(clip)).toBe(9_000_000)
  })

  test('a clip keeps a minimum length', () => {
    const fromEnd = music(
      trimAudioClip(withSong(), 'music', 'end', -20_000_000)
    )
    const fromStart = music(
      trimAudioClip(withSong(), 'music', 'start', 20_000_000)
    )

    expect(fromEnd.outUs - fromEnd.inUs).toBe(MIN_CLIP_US)
    expect(fromStart.outUs - fromStart.inUs).toBe(MIN_CLIP_US)
  })

  test('returns the same project when the trim is clamped to nothing', () => {
    const project = withSong()

    expect(trimAudioClip(project, 'music', 'end', 1_000_000)).toBe(project)
    expect(trimAudioClip(project, 'missing', 'end', -1_000_000)).toBe(project)
  })

  test('the trim range reports the limits of each edge', () => {
    const project = withSong(1_000_000)
    const clip = music(project)

    expect(audioTrimRangeUs(project, clip, 'start')).toEqual({
      minUs: -0,
      maxUs: 10_000_000 - MIN_CLIP_US,
    })
    expect(audioTrimRangeUs(project, clip, 'end')).toEqual({
      minUs: MIN_CLIP_US - 10_000_000,
      maxUs: 0,
    })
  })
})

describe('volumes', () => {
  test('an audio clip volume is clamped between silence and full', () => {
    expect(music(setAudioClipVolume(withSong(), 'music', 0.4)).volume).toBe(0.4)
    expect(music(setAudioClipVolume(withSong(), 'music', 3)).volume).toBe(1)
    expect(music(setAudioClipVolume(withSong(), 'music', -1)).volume).toBe(0)
  })

  test('muting a main clip sets its volume to zero', () => {
    const project = setClipVolume(withSong(), 'clip-a', 0)

    expect(project.clips[0]?.volume).toBe(0)
  })

  test('an unchanged volume returns the same project', () => {
    const project = withSong()

    expect(setAudioClipVolume(project, 'music', 1)).toBe(project)
    expect(setClipVolume(project, 'clip-a', 1)).toBe(project)
    expect(setClipVolume(project, 'missing', 0)).toBe(project)
  })
})

describe('setMainTrackMuted', () => {
  test('mutes and unmutes the main track without touching clip volumes', () => {
    const muted = setMainTrackMuted(withSong(), true)
    const unmuted = setMainTrackMuted(muted, false)

    expect(muted.mainTrackMuted).toBe(true)
    expect(unmuted.mainTrackMuted).toBe(false)
    expect(unmuted.clips).toBe(muted.clips)
    expect(muted.clips[0]?.volume).toBe(1)
  })

  test('an unchanged mute returns the same project', () => {
    const project = withSong()
    const muted = setMainTrackMuted(project, true)

    expect(setMainTrackMuted(project, false)).toBe(project)
    expect(setMainTrackMuted(muted, true)).toBe(muted)
  })
})

describe('deleteAudioClip', () => {
  test('removes the clip and lets its asset be pruned', () => {
    const project = pruneAssets(deleteAudioClip(withSong(), 'music'))

    expect(project.audioClips).toEqual([])
    expect(project.assets.song).toBeUndefined()
  })

  test('returns the same project for an unknown clip', () => {
    const project = withSong()

    expect(deleteAudioClip(project, 'missing')).toBe(project)
  })
})

describe('audio assets and the main track', () => {
  test('audio is never inserted into the magnetic main track', () => {
    const project = projectWith(videoAsset('a', 5_000_000))

    expect(insertClips(project, [{ clipId: 'x', asset: song }], 0)).toBe(
      project
    )
  })

  test('pruning keeps the assets audio clips use', () => {
    expect(pruneAssets(withSong()).assets.song).toBe(song)
  })
})

test('splits trimmed audio at the playhead and keeps the outside fades', () => {
  const project = withSong()
  const trimmed = trimAudioClip(project, 'music', 'start', 500_000)
  const faded = {
    ...trimmed,
    audioClips: [
      { ...music(trimmed), fadeInUs: 2_000_000, fadeOutUs: 3_000_000 },
    ],
  }
  expect(splitAudioClip(faded, 'music', 1_550_000, 'second')).toBe(faded)
  expect(
    splitAudioClip(faded, 'music', 2_500_000, 'second').audioClips
  ).toEqual([
    { ...music(faded), outUs: 1_500_000, fadeInUs: 1_000_000, fadeOutUs: 0 },
    {
      ...music(faded),
      id: 'second',
      startUs: 2_500_000,
      inUs: 1_500_000,
      fadeInUs: 0,
    },
  ])
})
