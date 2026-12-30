import { expect, test } from 'bun:test'
import {
  addAudioClip,
  type Asset,
  createProject,
  deleteAudioClip,
} from '@trimo/core'
import { beatStatus } from './beat-status'

const song: Asset = {
  id: 'song',
  uri: 'file:///song.m4a',
  kind: 'audio',
  durationUs: 10_000_000,
  width: 0,
  height: 0,
}

const withSong = (id: string) =>
  addAudioClip(createProject({ id, name: id, now: 0 }), song, 'music', 0)

const failed = { analyzing: false, failed: { projectId: 'a', clipId: 'music' } }

test('a failed analysis shows on the clip it ran on', () => {
  expect(beatStatus(failed, withSong('a'))).toBe('failed')
  expect(beatStatus({ analyzing: false, failed: null }, withSong('a'))).toBe(
    'idle'
  )
})

test('a failed analysis does not show in another project', () => {
  expect(beatStatus(failed, withSong('b'))).toBe('idle')
})

test('a failed analysis is forgotten once its clip is deleted', () => {
  expect(beatStatus(failed, deleteAudioClip(withSong('a'), 'music'))).toBe(
    'idle'
  )
})

test('an analysis in progress shows wherever the panel opens', () => {
  expect(beatStatus({ analyzing: true, failed: null }, withSong('b'))).toBe(
    'analyzing'
  )
})
