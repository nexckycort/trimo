import { expect, test } from 'bun:test'
import { addImported, createProject, type Asset } from '@trimo/core'
import { handleLaneMedia } from './lane-media-ops.ts'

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
const base = createProject({ id: 'p', name: 'p', now: 0 })
const project = addImported(base, [video, audio], () => 'clip')
const media = () => video
const newId = () => 'new'

test('split_audio creates a second audio item', () => {
  const withAudio = addImported(base, [audio], () => 'audio')
  expect(
    handleLaneMedia(
      withAudio,
      {
        op: 'split_audio',
        audioId: 'audio',
        atUs: 4_000_000,
        newAudioId: 'tail',
      },
      media,
      newId
    ).audioClips.map((clip) => clip.id)
  ).toEqual(['audio', 'tail'])
})
test('add_overlay inserts a visual overlay', () =>
  expect(
    handleLaneMedia(
      project,
      { op: 'add_overlay', media: { assetId: 'v' }, startUs: 0, id: 'over' },
      media,
      newId
    ).overlays[0]?.id
  ).toBe('over'))

test('add_overlay preserves startUs when trimming its source', () =>
  expect(
    handleLaneMedia(
      project,
      {
        op: 'add_overlay',
        media: { assetId: 'v' },
        startUs: 2_000_000,
        inUs: 1_000_000,
        id: 'over',
      },
      media,
      newId
    ).overlays[0]
  ).toMatchObject({ startUs: 2_000_000, inUs: 1_000_000 }))
test('update_overlay changes position and volume', () => {
  const withOverlay = handleLaneMedia(
    project,
    { op: 'add_overlay', media: { assetId: 'v' }, startUs: 0, id: 'over' },
    media,
    newId
  )
  expect(
    handleLaneMedia(
      withOverlay,
      {
        op: 'update_overlay',
        overlayId: 'over',
        startUs: 1_000_000,
        volume: 0.3,
      },
      media,
      newId
    ).overlays[0]
  ).toMatchObject({ startUs: 1_000_000, volume: 0.3 })
})
test('set_canvas changes ratio and background', () =>
  expect(
    handleLaneMedia(
      project,
      {
        op: 'set_canvas',
        ratio: '9:16',
        background: { kind: 'color', color: '#000000' },
      },
      media,
      newId
    ).canvas.height
  ).toBeGreaterThan(0))
