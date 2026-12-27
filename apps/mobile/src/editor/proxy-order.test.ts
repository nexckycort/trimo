import { describe, expect, test } from 'bun:test'
import {
  type Asset,
  addOverlay,
  createProject,
  insertClips,
  reverseClip,
} from '@trimo/core'
import { proxyOrder } from './proxy-order'

const video = (id: string, durationUs = 5_000_000): Asset => ({
  id,
  uri: `file:///media/${id}.mp4`,
  kind: 'video',
  durationUs,
  width: 1920,
  height: 1080,
})

const image = (id: string): Asset => ({
  id,
  uri: `file:///media/${id}.jpg`,
  kind: 'image',
  durationUs: 0,
  width: 1080,
  height: 1920,
})

const projectWith = (...assets: Asset[]) =>
  insertClips(
    createProject({ id: 'p1', name: 'Test', now: 0 }),
    assets.map((asset) => ({ clipId: `clip-${asset.id}`, asset })),
    0
  )

const ids = (project: Parameters<typeof proxyOrder>[0]) =>
  proxyOrder(project).videos.map((asset) => asset.id)

describe('proxyOrder', () => {
  test('keeps the asset order and publishes the first video early', () => {
    const project = projectWith(video('a'), image('still'), video('b'))
    expect(ids(project)).toEqual(['a', 'b'])
    expect(proxyOrder(project).earlyId).toBe('a')
  })

  test('has nothing to publish early without videos', () => {
    expect(proxyOrder(projectWith(image('still')))).toEqual({
      videos: [],
      earlyId: undefined,
    })
  })

  test('puts the overlay playing over the first clip right after it', () => {
    const project = addOverlay(
      projectWith(video('a'), video('b'), video('c')),
      video('pip'),
      'o1',
      0
    )
    expect(ids(project)).toEqual(['a', 'pip', 'b', 'c'])
    expect(proxyOrder(project).earlyId).toBe('pip')
  })

  test('moves the first clip ahead of assets stored before it', () => {
    const base = projectWith(video('a'), video('b'))
    const project = addOverlay(
      { ...base, clips: [...base.clips].reverse() },
      video('pip'),
      'o1',
      0
    )
    expect(ids(project)).toEqual(['b', 'pip', 'a'])
    expect(proxyOrder(project).earlyId).toBe('pip')
  })

  test('prioritizes a reordered first video without an overlay', () => {
    const base = projectWith(video('a'), video('b'), video('c'))
    const project = { ...base, clips: [...base.clips].reverse() }
    expect(ids(project)).toEqual(['c', 'a', 'b'])
    expect(proxyOrder(project).earlyId).toBe('c')
  })

  test('uses playback duration when a fast clip ends before the overlay', () => {
    const base = addOverlay(
      projectWith(video('a'), video('b')),
      video('pip'),
      'o1',
      3_000_000
    )
    const project = {
      ...base,
      clips: base.clips.map((clip) => ({ ...clip, speed: 2 })),
    }
    expect(ids(project)).toEqual(['a', 'b', 'pip'])
    expect(proxyOrder(project).earlyId).toBe('a')
  })

  test('picks the earliest overlay of the first clip', () => {
    const project = addOverlay(
      addOverlay(projectWith(video('a'), video('b')), video('late'), 'o1', 2e6),
      video('soon'),
      'o2',
      1e6
    )
    expect(ids(project)).toEqual(['a', 'soon', 'b', 'late'])
    expect(proxyOrder(project).earlyId).toBe('soon')
  })

  test('never lists an asset twice', () => {
    const project = addOverlay(
      addOverlay(projectWith(video('a'), video('b')), video('b'), 'o1', 0),
      video('b'),
      'o2',
      1e6
    )
    expect(ids(project)).toEqual(['a', 'b'])
    expect(proxyOrder(project).earlyId).toBe('b')
  })

  test('ignores an overlay of the first clip’s own video', () => {
    const project = addOverlay(
      projectWith(video('a'), video('b')),
      video('a'),
      'o1',
      0
    )
    expect(ids(project)).toEqual(['a', 'b'])
    expect(proxyOrder(project).earlyId).toBe('a')
  })

  test('ignores image overlays and overlays after the first clip', () => {
    const project = addOverlay(
      addOverlay(projectWith(video('a'), video('b')), image('logo'), 'o1', 0),
      video('pip'),
      'o2',
      5e6
    )
    expect(ids(project)).toEqual(['a', 'b', 'pip'])
    expect(proxyOrder(project).earlyId).toBe('a')
  })

  test('keeps the order when the first clip is an image', () => {
    const project = addOverlay(
      projectWith(image('still'), video('a')),
      video('pip'),
      'o1',
      0
    )
    expect(ids(project)).toEqual(['a', 'pip'])
    expect(proxyOrder(project).earlyId).toBe('a')
  })

  test('keeps the order when the first clip is reversed', () => {
    const project = reverseClip(
      addOverlay(projectWith(video('a'), video('b')), video('pip'), 'o1', 0),
      'clip-a',
      video('a-reversed'),
      { inUs: 0, outUs: 5_000_000 }
    )
    expect(ids(project)).toEqual(['a', 'b', 'pip', 'a-reversed'])
    expect(proxyOrder(project).earlyId).toBe('a')
  })

  test('keeps the order when the first clip has no asset', () => {
    const base = addOverlay(
      projectWith(video('a'), video('b')),
      video('pip'),
      'o1',
      0
    )
    const project = {
      ...base,
      assets: { b: video('b'), pip: video('pip') },
    }
    expect(ids(project)).toEqual(['b', 'pip'])
    expect(proxyOrder(project).earlyId).toBe('b')
  })

  test('keeps the order without clips', () => {
    const base = addOverlay(projectWith(video('a')), video('pip'), 'o1', 0)
    const project = { ...base, clips: [] }
    expect(ids(project)).toEqual(['a', 'pip'])
    expect(proxyOrder(project).earlyId).toBe('a')
  })
})
