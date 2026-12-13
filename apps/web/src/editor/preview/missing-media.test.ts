import { describe, expect, test } from 'bun:test'
import {
  addAudioClip,
  createProject,
  type Asset,
  insertClips,
} from '@trimo/core'
import { missingMediaUsers } from './missing-media'

const asset = (id: string): Asset => ({
  id,
  uri: `media/${id}.mp4`,
  kind: 'video',
  durationUs: 4_000_000,
  width: 1920,
  height: 1080,
})

const project = insertClips(
  createProject({ id: 'p', name: 'P', now: 0 }),
  [
    { clipId: 'c1', asset: asset('a1') },
    { clipId: 'c2', asset: asset('a2') },
    { clipId: 'c3', asset: asset('a1') },
  ],
  0
)

describe('missingMediaUsers', () => {
  test('lists every clip that uses a missing asset, in timeline order', () => {
    expect(missingMediaUsers(project, { a1: true })).toEqual([
      { scope: 'clip', id: 'c1', index: 0 },
      { scope: 'clip', id: 'c3', index: 2 },
    ])
  })

  test('finds nothing when no asset is missing', () => {
    expect(missingMediaUsers(project, {})).toEqual([])
  })

  test('ignores an id the project does not know', () => {
    expect(missingMediaUsers(project, { ghost: true })).toEqual([])
  })

  test('finds a missing audio asset', () => {
    const music: Asset = { ...asset('m1'), kind: 'audio' }
    const withMusic = addAudioClip(project, music, 'au1', 0)
    expect(missingMediaUsers(withMusic, { m1: true })).toEqual([
      { scope: 'audio', id: 'au1', index: 0 },
    ])
  })
})
