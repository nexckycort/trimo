import { describe, expect, test } from 'bun:test'
import { type Asset, createProject } from '@trimo/core'
import { addFromBin } from './bin'
import { sourceAsset, sourceProject, sourceTimeline } from './source-preview'

const video: Asset = {
  id: 'v',
  uri: 'media/v.mp4',
  kind: 'video',
  durationUs: 4_000_000,
  width: 1080,
  height: 1920,
}

const audio: Asset = {
  id: 'a',
  uri: 'media/a.mp3',
  kind: 'audio',
  durationUs: 10_000_000,
  width: 0,
  height: 0,
}

const project = {
  ...createProject({ id: 'p', name: 'Project', now: 1 }),
  assets: { v: video, a: audio },
}

describe('sourceAsset', () => {
  test('finds an asset that waits in the bin', () => {
    expect(sourceAsset(project, 'v')).toBe(video)
  })

  test('nothing is previewed without an id', () => {
    expect(sourceAsset(project, null)).toBeNull()
  })

  test('an asset the timeline uses is no longer a source', () => {
    expect(sourceAsset(addFromBin(project, 'v', 'clip'), 'v')).toBeNull()
  })

  test('a removed asset is no longer a source', () => {
    expect(sourceAsset(project, 'gone')).toBeNull()
  })
})

describe('sourceProject', () => {
  test('holds only the previewed asset on a canvas of its shape', () => {
    const preview = sourceProject(video, 24)
    expect(Object.keys(preview.assets)).toEqual(['v'])
    expect(preview.clips.map((clip) => clip.assetId)).toEqual(['v'])
    expect(preview.canvas).toEqual({ width: 1080, height: 1920, fps: 24 })
  })

  test('leaves the edited project alone', () => {
    sourceProject(video, 30)
    expect(project.clips).toEqual([])
    expect(project.audioClips).toEqual([])
  })
})

describe('sourceTimeline', () => {
  test('a video plays for its whole length', () => {
    const timeline = sourceTimeline(video, 30)
    expect(timeline.durationUs).toBe(4_000_000)
    expect(timeline.segments).toHaveLength(1)
  })

  test('an audio file plays without a main clip', () => {
    const timeline = sourceTimeline(audio, 30)
    expect(timeline.durationUs).toBe(10_000_000)
    expect(timeline.audio).toHaveLength(1)
  })
})
