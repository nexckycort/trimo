import { describe, expect, test } from 'bun:test'
import { addAudioClip } from './audio.ts'
import {
  audioAsset,
  imageAsset,
  projectWith,
  videoAsset,
} from './fixtures.test-support.ts'
import { usersOfMedia } from './missing-media.ts'
import { addOverlay } from './overlays.ts'

const project = () =>
  addAudioClip(
    addOverlay(
      addOverlay(
        projectWith(videoAsset('a', 4_000_000), videoAsset('b', 4_000_000)),
        imageAsset('logo'),
        'o1',
        0
      ),
      imageAsset('photo'),
      'o2',
      0
    ),
    audioAsset('song', 2_000_000),
    'm1',
    0
  )

describe('usersOfMedia', () => {
  test('names the overlay whose image could not be read', () => {
    expect(usersOfMedia(project(), ['file:///media/photo.jpg'])).toEqual([
      { scope: 'overlay', id: 'o2', index: 1 },
    ])
  })

  test('finds clips through the proxy the preview played', () => {
    expect(
      usersOfMedia(project(), ['file:///proxies/b.mp4'], {
        b: 'file:///proxies/b.mp4',
      })
    ).toEqual([{ scope: 'clip', id: 'clip-b', index: 1 }])
  })

  test('lists clips, then overlays, then audio', () => {
    expect(
      usersOfMedia(project(), [
        'file:///media/song.m4a',
        'file:///media/logo.jpg',
        'file:///media/a.mp4',
      ]).map((user) => user.id)
    ).toEqual(['clip-a', 'o1', 'm1'])
  })

  test('is empty when the URIs belong to nothing in the project', () => {
    expect(usersOfMedia(project(), ['file:///media/gone.jpg'])).toEqual([])
  })
})
