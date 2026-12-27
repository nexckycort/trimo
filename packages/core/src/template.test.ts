import { describe, expect, test } from 'bun:test'
import { addAudioClip } from './audio.ts'
import { setClipSpeed } from './clip-timing.ts'
import {
  audioAsset,
  imageAsset,
  projectWith,
  videoAsset,
} from './fixtures.test-support.ts'
import { setClipStabilization } from './stabilize.ts'
import {
  audioFits,
  audioSlots,
  createTemplate,
  fillAudioSlot,
  fillSlot,
  fillSlots,
  isOriginalAudio,
  projectFromTemplate,
  restoreAudioSlot,
  setSlotStart,
  slotFit,
  slotStartRange,
  swapSlots,
  templateSlots,
  uniqueName,
} from './template.ts'
import { projectDurationUs, trimClip } from './timeline.ts'
import { setTransition } from './transitions.ts'

const intro = () =>
  setTransition(
    projectWith(videoAsset('a', 2_000_000), imageAsset('b')),
    'clip-a',
    { kind: 'dissolve', durationUs: 500_000 }
  )

const filled = () => fillSlot(intro(), 'clip-a', videoAsset('long', 9_000_000))
const both = () =>
  fillSlot(filled(), 'clip-b', videoAsset('other', 9_000_000), 3_000_000)

const withMusic = () =>
  addAudioClip(intro(), audioAsset('song', 4_000_000), 'm1', 1_000_000)

const NEW = { id: 'p2', name: 'Copy', now: 10 }

describe('templates', () => {
  test('a template keeps only the media its project still uses', () => {
    const project = {
      ...intro(),
      assets: { ...intro().assets, unused: videoAsset('unused', 1_000_000) },
    }

    const template = createTemplate(project, { id: 't1', name: 'T', now: 5 })

    expect(Object.keys(template.project.assets)).toEqual(['a', 'b'])
    expect(template).toMatchObject({ version: 1, id: 't1', createdAt: 5 })
  })

  test('a generated name gets a number when it is taken', () => {
    expect(uniqueName('Intro', [])).toBe('Intro')
    expect(uniqueName('Intro', ['Intro', 'Intro (2)'])).toBe('Intro (3)')
  })

  test('slot lookups follow replacements, timing changes and undo', () => {
    const project = intro()
    const original = templateSlots(project)
    const changed = fillSlot(project, 'clip-a', imageAsset('photo'))
    expect(templateSlots(changed)[0]).toMatchObject({
      assetId: 'photo',
      kind: 'image',
    })
    const faster = setClipSpeed(project, 'clip-a', 2)
    expect(templateSlots(faster)[1]?.startUs).toBe(500_000)
    expect(templateSlots(project)).toBe(original)
    expect(original[1]?.startUs).toBe(1_500_000)
    expect(projectDurationUs(faster)).toBe(
      projectDurationUs(project) - 1_000_000
    )
  })

  test('every main clip is a numbered slot with its duration', () => {
    expect(templateSlots(intro())).toEqual([
      {
        clipId: 'clip-a',
        index: 0,
        startUs: 0,
        durationUs: 2_000_000,
        kind: 'video',
        assetId: 'a',
      },
      {
        clipId: 'clip-b',
        index: 1,
        startUs: 1_500_000,
        durationUs: 3_000_000,
        kind: 'image',
        assetId: 'b',
      },
    ])
  })
})

describe('filling a slot', () => {
  test('keeps the slot duration and the transition', () => {
    const project = fillSlot(intro(), 'clip-a', videoAsset('long', 9_000_000))

    expect(project.clips[0]).toMatchObject({
      assetId: 'long',
      inUs: 0,
      outUs: 2_000_000,
      transition: { kind: 'dissolve', durationUs: 500_000 },
    })
    expect(projectDurationUs(project)).toBe(projectDurationUs(intro()))
  })

  test('drops the stabilization so filling a slot never starts an analysis', () => {
    const project = fillSlot(
      setClipStabilization(intro(), 'clip-a', 0.6),
      'clip-a',
      videoAsset('long', 9_000_000)
    )

    expect(project.clips[0]?.stabilize).toBe(null)
  })

  test('a video shorter than the slot does not fit', () => {
    const project = intro()
    const short = videoAsset('short', 1_000_000)

    expect(slotFit(project, 'clip-a', short)).toBe('tooShort')
    expect(fillSlot(project, 'clip-a', short)).toBe(project)
  })

  test('a photo always fits and plays at normal speed', () => {
    const fast = setClipSpeed(intro(), 'clip-a', 2)

    const project = fillSlot(fast, 'clip-a', imageAsset('photo'))

    expect(project.clips[0]).toMatchObject({
      assetId: 'photo',
      inUs: 0,
      outUs: 1_000_000,
      speed: 1,
    })
  })

  test('a sped-up slot reads as much of the new video as the old one', () => {
    const fast = setClipSpeed(intro(), 'clip-a', 2)

    const project = fillSlot(fast, 'clip-a', videoAsset('long', 9_000_000))

    expect(project.clips[0]).toMatchObject({ outUs: 2_000_000, speed: 2 })
    expect(projectDurationUs(project)).toBe(projectDurationUs(fast))
  })

  test('a video can fill a photo slot', () => {
    const project = fillSlot(intro(), 'clip-b', videoAsset('long', 9_000_000))

    expect(project.clips[1]).toMatchObject({ inUs: 0, outUs: 3_000_000 })
  })

  test('audio never fills a slot', () => {
    expect(slotFit(intro(), 'clip-a', audioAsset('m', 9_000_000))).toBe(
      'notVisual'
    )
  })
})

describe('choosing the part of a video that fills a slot', () => {
  test('trimming keeps the media table and ignores an unchanged start', () => {
    const project = filled()
    const moved = setSlotStart(project, 'clip-a', 7_000_000)
    expect(moved.assets).toBe(project.assets)
    expect(moved.clips[1]).toBe(project.clips[1])
    expect(setSlotStart(moved, 'clip-a', 9_000_000)).toBe(moved)
    expect(setSlotStart(project, 'clip-b', 1)).toBe(project)
  })

  test('moves only the in point', () => {
    const project = setSlotStart(filled(), 'clip-a', 4_000_000)

    expect(project.clips[0]).toMatchObject({
      inUs: 4_000_000,
      outUs: 6_000_000,
    })
  })

  test('stops at the end of the video', () => {
    const project = setSlotStart(filled(), 'clip-a', 8_000_000)

    expect(project.clips[0]).toMatchObject({
      inUs: 7_000_000,
      outUs: 9_000_000,
    })
    expect(slotStartRange(filled(), 'clip-a')).toEqual({
      inUs: 0,
      lengthUs: 2_000_000,
      maxInUs: 7_000_000,
    })
  })

  test('photos have no range to choose from', () => {
    expect(slotStartRange(intro(), 'clip-b')).toBeNull()
  })
})

describe('swapSlots', () => {
  test('trades the videos and keeps each slot as long as it was', () => {
    const before = setSlotStart(both(), 'clip-a', 4_000_000)
    const after = swapSlots(before, 'clip-a', 'clip-b')

    expect(after.clips.map((clip) => clip.assetId)).toEqual(
      before.clips.map((clip) => clip.assetId).reverse()
    )
    expect(after.clips.map((clip) => clip.inUs)).toEqual([3_000_000, 4_000_000])
    expect(templateSlots(after).map((slot) => slot.durationUs)).toEqual(
      templateSlots(before).map((slot) => slot.durationUs)
    )
    expect(after.clips.map((clip) => clip.id)).toEqual(['clip-a', 'clip-b'])
  })

  test('changes nothing when a video is too short for its new slot', () => {
    const short = fillSlot(intro(), 'clip-a', videoAsset('mine', 2_000_000))
    const long = {
      ...short,
      clips: short.clips.map((clip) =>
        clip.id === 'clip-b' ? { ...clip, outUs: 5_000_000 } : clip
      ),
    }

    expect(swapSlots(long, 'clip-a', 'clip-b')).toBe(long)
    expect(swapSlots(long, 'clip-a', 'clip-a')).toBe(long)
  })
})

describe('using a template', () => {
  test('bulk changes match individual fills and skip invalid or excess picks', () => {
    const source = intro()
    const video = videoAsset('new', 9_000_000)
    const photo = imageAsset('photo')
    const short = videoAsset('short', 10)
    expect(fillSlots(source, [short])).toBe(source)
    expect(fillSlots(source, [short, photo, video])).toEqual(
      fillSlot(source, 'clip-b', photo)
    )
    expect(fillSlots(source, [video, photo])).toEqual(
      fillSlot(fillSlot(source, 'clip-a', video), 'clip-b', photo)
    )
  })

  test('fills the slots in order and keeps the rest as they were', () => {
    const template = createTemplate(intro(), { id: 't', name: 'T', now: 0 })

    const project = projectFromTemplate(
      template,
      [videoAsset('mine', 5_000_000)],
      NEW
    )

    expect(project?.clips.map((clip) => clip.assetId)).toEqual(['mine', 'b'])
    expect(Object.keys(project?.assets ?? {})).toEqual(['b', 'mine'])
    expect(project).toMatchObject({ id: 'p2', name: 'Copy', createdAt: 10 })
    expect(template.project).toEqual(intro())
  })

  test('refuses a pick that does not fit its slot', () => {
    const template = createTemplate(intro(), { id: 't', name: 'T', now: 0 })

    expect(
      projectFromTemplate(template, [videoAsset('short', 100_000)], NEW)
    ).toBeNull()
  })

  test('keeps a trimmed slot trimmed', () => {
    const trimmed = trimClip(intro(), 'clip-a', 'start', 500_000)
    const template = createTemplate(trimmed, { id: 't', name: 'T', now: 0 })

    const project = projectFromTemplate(
      template,
      [videoAsset('mine', 5_000_000)],
      NEW
    )

    expect(projectDurationUs(project!)).toBe(projectDurationUs(trimmed))
  })
})

describe('replacing the music', () => {
  test('keeps when and how long it plays', () => {
    const project = fillAudioSlot(
      withMusic(),
      'm1',
      audioAsset('other', 6_000_000)
    )

    expect(audioSlots(project)).toEqual([
      {
        audioClipId: 'm1',
        startUs: 1_000_000,
        durationUs: 4_000_000,
        assetId: 'other',
      },
    ])
  })

  test('a song shorter than the original does not fit', () => {
    const project = withMusic()
    const short = audioAsset('short', 1_000_000)

    expect(audioFits(project, 'm1', short)).toBe(false)
    expect(fillAudioSlot(project, 'm1', short)).toBe(project)
  })

  test('takes the sound of a video but not a photo', () => {
    const song = audioAsset('other', 6_000_000)
    const project = withMusic()
    expect(
      audioSlots(fillAudioSlot(project, 'm1', { ...song, kind: 'video' }))[0]
        ?.assetId
    ).toBe('other')
    expect(fillAudioSlot(project, 'm1', { ...song, kind: 'image' })).toBe(
      project
    )
  })

  test('the original comes back from the template', () => {
    const template = createTemplate(withMusic(), { id: 't', name: 'T', now: 0 })
    const replaced = fillAudioSlot(
      withMusic(),
      'm1',
      audioAsset('other', 6_000_000)
    )

    const restored = restoreAudioSlot(replaced, template, 'm1')

    expect(restored.audioClips).toEqual(withMusic().audioClips)
    expect(restored.assets.song).toEqual(withMusic().assets.song)
    expect(isOriginalAudio(replaced, template, 'm1')).toBe(false)
    expect(isOriginalAudio(restored, template, 'm1')).toBe(true)
    expect(restoreAudioSlot(restored, template, 'm1')).toBe(restored)
  })
})
