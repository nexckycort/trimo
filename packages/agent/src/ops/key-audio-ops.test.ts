import { expect, test } from 'bun:test'
import {
  addAudioClip,
  addImported,
  createProject,
  trimAudioClip,
  type Asset,
} from '@trimo/core'
import { handleKeyAudio } from './key-audio-ops.ts'

const video: Asset = {
  id: 'v',
  uri: 'v',
  kind: 'video',
  durationUs: 8_000_000,
  width: 100,
  height: 100,
}
const audio: Asset = {
  id: 'a',
  uri: 'a',
  kind: 'audio',
  durationUs: 8_000_000,
  width: 0,
  height: 0,
}
const project = addImported(
  createProject({ id: 'p', name: 'p', now: 0 }),
  [video],
  () => 'clip'
)
const media = () => audio
const newId = () => 'new'

test('set_keyframe adds a transform keyframe', () =>
  expect(
    handleKeyAudio(
      project,
      {
        op: 'set_keyframe',
        target: { kind: 'clip', id: 'clip' },
        atUs: 1_000_000,
        transform: { x: 0.4 },
      },
      media,
      newId
    ).clips[0]?.keyframes
  ).toHaveLength(1))
test('remove_keyframe removes a keyframe', () => {
  const keyed = handleKeyAudio(
    project,
    {
      op: 'set_keyframe',
      target: { kind: 'clip', id: 'clip' },
      atUs: 1_000_000,
    },
    media,
    newId
  )
  expect(
    handleKeyAudio(
      keyed,
      {
        op: 'remove_keyframe',
        target: { kind: 'clip', id: 'clip' },
        atUs: 1_000_000,
      },
      media,
      newId
    ).clips[0]?.keyframes
  ).toHaveLength(0)
})
test('add_audio creates an audio lane item', () =>
  expect(
    handleKeyAudio(
      project,
      { op: 'add_audio', media: { assetId: 'a' }, startUs: 0, id: 'audio' },
      media,
      newId
    ).audioClips[0]?.id
  ).toBe('audio'))

test('add_audio preserves startUs when trimming its source', () =>
  expect(
    handleKeyAudio(
      project,
      {
        op: 'add_audio',
        media: { assetId: 'a' },
        startUs: 2_000_000,
        inUs: 1_000_000,
        id: 'audio',
      },
      media,
      newId
    ).audioClips[0]
  ).toMatchObject({ startUs: 2_000_000, inUs: 1_000_000 }))
test('add_audio adds only the sound of a video', () => {
  const added = handleKeyAudio(
    project,
    {
      op: 'add_audio',
      media: { assetId: 'v2' },
      startUs: 1_000_000,
      id: 'sound',
    },
    () => ({ ...video, id: 'v2' }),
    newId
  )
  expect(added.clips).toEqual(project.clips)
  expect(added.audioClips[0]).toMatchObject({
    id: 'sound',
    assetId: 'v2',
    startUs: 1_000_000,
  })
})
test('update_audio changes volume', () => {
  const added = handleKeyAudio(
    project,
    { op: 'add_audio', media: { assetId: 'a' }, startUs: 0, id: 'audio' },
    media,
    newId
  )
  expect(
    handleKeyAudio(
      added,
      { op: 'update_audio', audioId: 'audio', volume: 0.3 },
      media,
      newId
    ).audioClips[0]?.volume
  ).toBe(0.3)
})
test('update_audio can move a trimmed window beyond its old end', () => {
  const added = addAudioClip(project, audio, 'audio', 0)
  const trimmed = trimAudioClip(
    trimAudioClip(added, 'audio', 'start', 1_000_000),
    'audio',
    'end',
    -6_000_000
  )
  const updated = handleKeyAudio(
    trimmed,
    { op: 'update_audio', audioId: 'audio', inUs: 5_000_000, outUs: 6_000_000 },
    media,
    newId
  )
  expect(updated.audioClips[0]).toMatchObject({
    inUs: 5_000_000,
    outUs: 6_000_000,
  })
})
test('update_audio moves a trimmed window backward', () => {
  const added = addAudioClip(project, audio, 'audio', 3_000_000)
  const trimmed = trimAudioClip(added, 'audio', 'start', 5_000_000)
  const updated = handleKeyAudio(
    trimmed,
    { op: 'update_audio', audioId: 'audio', inUs: 1_000_000, outUs: 2_000_000 },
    media,
    newId
  )
  expect(updated.audioClips[0]).toMatchObject({
    inUs: 1_000_000,
    outUs: 2_000_000,
  })
})
test('update_audio lowers the in-point before timeline start', () => {
  const added = addAudioClip(project, audio, 'audio', 0)
  const trimmed = trimAudioClip(added, 'audio', 'start', 5_000_000)
  const updated = handleKeyAudio(
    trimmed,
    { op: 'update_audio', audioId: 'audio', inUs: 3_000_000 },
    media,
    newId
  )
  expect(updated.audioClips[0]).toMatchObject({ inUs: 3_000_000 })
})
test('update_audio sets cleanup, the voice flag and ducking', () => {
  const added = addAudioClip(project, audio, 'audio', 0)
  const updated = handleKeyAudio(
    added,
    {
      op: 'update_audio',
      audioId: 'audio',
      noiseReduction: 0.4,
      enhanceVoice: true,
      voice: true,
      duck: { amountDb: 18 },
    },
    media,
    newId
  )
  expect(updated.audioClips[0]).toMatchObject({
    noiseReduction: 0.4,
    enhanceVoice: true,
    voice: true,
    duck: { amountDb: 18, attackUs: 200_000, releaseUs: 600_000 },
  })
  const cleared = handleKeyAudio(
    updated,
    {
      op: 'update_audio',
      audioId: 'audio',
      noiseReduction: 0,
      enhanceVoice: false,
      voice: false,
      duck: null,
    },
    media,
    newId
  )
  expect(cleared.audioClips[0]).toEqual(added.audioClips[0])
})
test('add_audio accepts the cleanup options', () => {
  const added = handleKeyAudio(
    project,
    {
      op: 'add_audio',
      media: { assetId: 'a' },
      startUs: 0,
      id: 'music',
      duck: {},
    },
    media,
    newId
  )
  expect(added.audioClips[0]?.duck).toEqual({
    amountDb: 12,
    attackUs: 200_000,
    releaseUs: 600_000,
  })
})
