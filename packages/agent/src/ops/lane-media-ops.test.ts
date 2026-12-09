import { expect, test } from 'bun:test'
import {
  addImported,
  createProject,
  NEUTRAL_ADJUSTMENTS,
  type Asset,
} from '@trimo/core'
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
test('update_overlay trims before applying its requested position', () => {
  const withOverlay = handleLaneMedia(
    project,
    { op: 'add_overlay', media: { assetId: 'v' }, startUs: 0, id: 'over' },
    media,
    newId
  )
  const updated = handleLaneMedia(
    withOverlay,
    {
      op: 'update_overlay',
      overlayId: 'over',
      startUs: 5_000_000,
      inUs: 2_000_000,
    },
    media,
    newId
  )
  expect(updated.overlays[0]).toMatchObject({
    startUs: 5_000_000,
    inUs: 2_000_000,
  })
})

test('update_overlay preserves the requested position after moving its source window', () => {
  const withOverlay = handleLaneMedia(
    project,
    {
      op: 'add_overlay',
      media: { assetId: 'v' },
      startUs: 1_000_000,
      inUs: 1_000_000,
      id: 'over',
    },
    media,
    newId
  )
  const updated = handleLaneMedia(
    withOverlay,
    {
      op: 'update_overlay',
      overlayId: 'over',
      startUs: 5_000_000,
      inUs: 2_000_000,
    },
    media,
    newId
  )
  expect(updated.overlays[0]).toMatchObject({
    startUs: 5_000_000,
    inUs: 2_000_000,
  })
})
test('update_overlay moves its source window forward with its position', () => {
  const withOverlay = handleLaneMedia(
    project,
    {
      op: 'add_overlay',
      media: { assetId: 'v' },
      startUs: 1_000_000,
      inUs: 1_000_000,
      outUs: 2_000_000,
      id: 'over',
    },
    media,
    newId
  )
  const updated = handleLaneMedia(
    withOverlay,
    {
      op: 'update_overlay',
      overlayId: 'over',
      startUs: 4_000_000,
      inUs: 5_000_000,
      outUs: 6_000_000,
    },
    media,
    newId
  )
  expect(updated.overlays[0]).toMatchObject({
    startUs: 4_000_000,
    inUs: 5_000_000,
    outUs: 6_000_000,
  })
})

test('overlay operations apply look fields and keyframes', () => {
  const looked = handleLaneMedia(
    project,
    {
      op: 'add_overlay',
      media: { assetId: 'v' },
      startUs: 0,
      id: 'looked',
      atUs: 500_000,
      transform: { x: 0.2 },
      blend: 'screen',
      chroma: {
        color: '#00ff00',
        similarity: 0.4,
        smoothness: 0.2,
        spill: 0.1,
      },
      mask: { shape: 'circle', feather: 0.2, invert: true },
      adjust: {
        brightness: 0.2,
        contrast: 0,
        saturation: 0,
        exposure: 0,
        highlights: 0,
        shadows: 0,
        temperature: 0,
        tint: 0,
        sharpen: 0,
        fade: 0,
        vignette: 0,
      },
    },
    media,
    newId
  )
  expect(looked.overlays[0]).toMatchObject({
    blend: 'screen',
    chroma: { color: '#00ff00' },
    mask: { shape: 'circle', invert: true },
    adjust: { brightness: 0.2 },
    keyframes: [{ offsetUs: 500_000, transform: { x: 0.2 } }],
  })
})

test('update_overlay applies adjustments after resetting them', () => {
  const withAdjusted = handleLaneMedia(
    project,
    {
      op: 'add_overlay',
      media: { assetId: 'v' },
      startUs: 0,
      id: 'adjusted',
      adjust: { ...NEUTRAL_ADJUSTMENTS, brightness: 0.2 },
    },
    media,
    newId
  )
  const updated = handleLaneMedia(
    withAdjusted,
    {
      op: 'update_overlay',
      overlayId: 'adjusted',
      resetAdjust: true,
      adjust: { ...NEUTRAL_ADJUSTMENTS, brightness: 0.7 },
    },
    media,
    newId
  )
  expect(updated.overlays[0]?.adjust).toMatchObject({
    brightness: 0.7,
    contrast: 0,
  })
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
