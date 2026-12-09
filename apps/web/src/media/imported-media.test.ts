import { describe, expect, test } from 'bun:test'
import { type MediaProbe, mediaPath, toAsset } from './imported-media'

const video: MediaProbe = {
  kind: 'video',
  durationUs: 4_000_000.4,
  width: 1080,
  height: 1920,
  rotation: 90,
  codec: 'avc',
  canDecode: true,
  hasAudio: true,
}

const audio: MediaProbe = {
  kind: 'audio',
  durationUs: 10_000_000,
  codec: 'aac',
  canDecode: true,
}

describe('toAsset', () => {
  test('a decodable video becomes a video asset with its display size', () => {
    expect(toAsset(video, 'a', 'media/a.mov')).toEqual({
      id: 'a',
      uri: 'media/a.mov',
      kind: 'video',
      durationUs: 4_000_000,
      width: 1080,
      height: 1920,
    })
  })

  test('a photo has no duration of its own', () => {
    expect(
      toAsset({ kind: 'image', width: 800, height: 600 }, 'p', 'media/p.jpg')
    ).toMatchObject({ kind: 'image', durationUs: 0, width: 800, height: 600 })
  })

  test('an audio file has no size', () => {
    expect(toAsset(audio, 's', 'media/s.mp3')).toMatchObject({
      kind: 'audio',
      width: 0,
      height: 0,
    })
  })

  test('unreadable, undecodable and too-short media are rejected', () => {
    expect(toAsset(null, 'x', 'media/x')).toBeNull()
    expect(toAsset({ ...video, canDecode: false }, 'x', 'media/x')).toBeNull()
    expect(toAsset({ ...video, durationUs: 50_000 }, 'x', 'media/x')).toBeNull()
    expect(toAsset({ ...audio, canDecode: false }, 'x', 'media/x')).toBeNull()
    expect(
      toAsset({ kind: 'image', width: 0, height: 0 }, 'x', 'media/x')
    ).toBeNull()
  })
})

test('media keeps its extension, or takes one from its type', () => {
  expect(mediaPath('a', { name: 'Clip.MOV', type: 'video/quicktime' })).toBe(
    'media/a.mov'
  )
  expect(mediaPath('b', { name: 'pasted', type: 'image/png' })).toBe(
    'media/b.png'
  )
  expect(mediaPath('c', { name: 'noext', type: '' })).toBe('media/c')
})
