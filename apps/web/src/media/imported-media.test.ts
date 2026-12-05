import { describe, expect, test } from 'bun:test'
import { createProject, IMAGE_CLIP_US } from '@trimo/core'
import {
  addImported,
  type MediaProbe,
  mediaPath,
  toAsset,
} from './imported-media'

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

const ids = () => {
  const counter = { next: 0 }
  return () => `id-${++counter.next}`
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

describe('addImported', () => {
  const project = createProject({ id: 'p', name: 'P', now: 0 })
  const clipAsset = toAsset(video, 'v', 'media/v.mp4')!
  const photo = toAsset(
    { kind: 'image', width: 800, height: 600 },
    'i',
    'media/i.jpg'
  )!
  const song = toAsset(audio, 's', 'media/s.mp3')!
  const voice = toAsset(
    { ...audio, durationUs: 3_000_000 },
    'w',
    'media/w.m4a'
  )!

  test('videos and photos join the end of the main track in order', () => {
    const first = addImported(project, [clipAsset], ids())
    const next = addImported(first, [photo, clipAsset], ids())
    expect(next.clips.map((clip) => [clip.assetId, clip.outUs])).toEqual([
      ['v', 4_000_000],
      ['i', IMAGE_CLIP_US],
      ['v', 4_000_000],
    ])
  })

  test('the first clip sets the canvas to its shape', () => {
    expect(addImported(project, [clipAsset], ids()).canvas).toMatchObject({
      width: 1080,
      height: 1920,
    })
  })

  test('audio files go on the audio track one after another', () => {
    const next = addImported(project, [song, clipAsset, voice], ids())
    expect(next.clips).toHaveLength(1)
    expect(next.audioClips.map((clip) => [clip.assetId, clip.startUs])).toEqual(
      [
        ['s', 0],
        ['w', 10_000_000],
      ]
    )
    expect(Object.keys(next.assets).sort()).toEqual(['s', 'v', 'w'])
  })

  test('nothing imported leaves the project untouched', () => {
    expect(addImported(project, [], ids())).toBe(project)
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
