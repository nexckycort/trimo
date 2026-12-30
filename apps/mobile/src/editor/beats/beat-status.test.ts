import { expect, test } from 'bun:test'
import {
  addAudioClip,
  type Asset,
  audioClipToAnalyze,
  createProject,
  deleteAudioClip,
  moveAudioClip,
} from '@trimo/core'
import { beatStatus, beatTargetEdges, edgesPassed } from './beat-status'

const audio = (id: string): Asset => ({
  id,
  uri: `file:///${id}.m4a`,
  kind: 'audio',
  durationUs: 10_000_000,
  width: 0,
  height: 0,
})

const withSong = (id: string) =>
  addAudioClip(
    createProject({ id, name: id, now: 0 }),
    audio('song'),
    'music',
    0
  )

const withTwoSongs = (id: string) =>
  addAudioClip(withSong(id), audio('outro'), 'outro', 10_000_000)

const failed = { analyzing: false, failed: { projectId: 'a', clipId: 'music' } }

test('a failed analysis shows on the clip it ran on', () => {
  expect(beatStatus(failed, withSong('a'), 0)).toBe('failed')
  expect(beatStatus({ analyzing: false, failed: null }, withSong('a'), 0)).toBe(
    'idle'
  )
})

test('a failed analysis does not show in another project', () => {
  expect(beatStatus(failed, withSong('b'), 0)).toBe('idle')
})

test('a failed analysis is forgotten once its clip is deleted', () => {
  expect(beatStatus(failed, deleteAudioClip(withSong('a'), 'music'), 0)).toBe(
    'idle'
  )
})

test('a failed analysis shows only while the playhead would analyze its clip', () => {
  const project = withTwoSongs('a')
  expect(beatStatus(failed, project, 9_999_999)).toBe('failed')
  expect(beatStatus(failed, project, 10_000_000)).toBe('idle')
  expect(beatStatus(failed, project, 15_000_000)).toBe('idle')
  expect(beatStatus(failed, project, 5_000_000)).toBe('failed')
})

test('a failed analysis shows past the last clip only on the fallback clip', () => {
  const project = withTwoSongs('a')
  const outro = {
    analyzing: false,
    failed: { projectId: 'a', clipId: 'outro' },
  }
  expect(beatStatus(failed, project, 25_000_000)).toBe('failed')
  expect(beatStatus(outro, project, 25_000_000)).toBe('idle')
})

test('a failed analysis waits for the playhead before it shows', () => {
  expect(beatStatus(failed, withSong('a'), null)).toBe('idle')
})

test('an analysis in progress shows wherever the panel opens', () => {
  const analyzing = { analyzing: true, failed: null }
  expect(beatStatus(analyzing, withSong('b'), 0)).toBe('analyzing')
  expect(beatStatus(analyzing, withSong('b'), null)).toBe('analyzing')
})

test('the clip to analyze only changes when the playhead passes an edge', () => {
  const project = moveAudioClip(withTwoSongs('a'), 'outro', 6_000_000)
  const edges = beatTargetEdges(project)
  const times = Array.from({ length: 200 }, (_, index) => index * 100_000)
  const changes = times.filter(
    (timeUs) =>
      timeUs > 0 &&
      audioClipToAnalyze(project, timeUs)?.id !==
        audioClipToAnalyze(project, timeUs - 100_000)?.id
  )
  expect(changes.length).toBeGreaterThan(0)
  expect(
    changes.every(
      (timeUs) =>
        edgesPassed(edges, timeUs) !== edgesPassed(edges, timeUs - 100_000)
    )
  ).toBe(true)
  expect(edgesPassed(edges, 5_999_999)).toBe(1)
  expect(edgesPassed(edges, 6_000_000)).toBe(2)
  expect(edgesPassed([], 6_000_000)).toBe(0)
})
