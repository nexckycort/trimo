import { describe, expect, test } from 'bun:test'
import {
  imageAsset,
  overlayOn,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { CLIP_FRAMING } from './project.ts'
import {
  clipAtTime,
  deleteClip,
  IMAGE_CLIP_US,
  insertClips,
  layoutClips,
  MIN_CLIP_US,
  moveClip,
  projectDurationUs,
  projectEndUs,
  pruneAssets,
  splitClip,
  trimClip,
  trimRangeUs,
} from './timeline.ts'

const defaults = {
  volume: 1,
  filter: null,
  fadeInUs: 0,
  fadeOutUs: 0,
  speed: 1,
  reversed: null,
  ...CLIP_FRAMING,
}

describe('insertClips', () => {
  test('places clips back to back with no gaps', () => {
    const project = projectWith(
      videoAsset('a', 2_000_000),
      videoAsset('b', 3_000_000)
    )

    expect(
      layoutClips(project.clips).map((clip) => [clip.startUs, clip.endUs])
    ).toEqual([
      [0, 2_000_000],
      [2_000_000, 5_000_000],
    ])
    expect(projectDurationUs(project)).toBe(5_000_000)
  })

  test('gives images a default duration', () => {
    const project = projectWith(imageAsset('img'))

    expect(projectDurationUs(project)).toBe(IMAGE_CLIP_US)
  })

  test('takes the canvas from the first asset', () => {
    const project = projectWith(videoAsset('a', 1_000_000))

    expect(project.canvas).toEqual({ width: 1920, height: 1080, fps: 30 })
  })

  test('inserts before the clip under the playhead when in its first half', () => {
    const project = insertClips(
      projectWith(videoAsset('a', 2_000_000), videoAsset('b', 2_000_000)),
      [{ clipId: 'clip-c', asset: videoAsset('c', 1_000_000) }],
      2_500_000
    )

    expect(project.clips.map((clip) => clip.id)).toEqual([
      'clip-a',
      'clip-c',
      'clip-b',
    ])
  })

  test('inserts after the clip under the playhead when in its second half', () => {
    const project = insertClips(
      projectWith(videoAsset('a', 2_000_000), videoAsset('b', 2_000_000)),
      [{ clipId: 'clip-c', asset: videoAsset('c', 1_000_000) }],
      1_500_000
    )

    expect(project.clips.map((clip) => clip.id)).toEqual([
      'clip-a',
      'clip-c',
      'clip-b',
    ])
  })
})

describe('splitClip', () => {
  test('cuts the clip under the playhead in two', () => {
    const project = splitClip(
      projectWith(videoAsset('a', 4_000_000)),
      1_500_000,
      'clip-a2'
    )

    expect(project.clips).toEqual([
      { id: 'clip-a', assetId: 'a', inUs: 0, outUs: 1_500_000, ...defaults },
      {
        id: 'clip-a2',
        assetId: 'a',
        inUs: 1_500_000,
        outUs: 4_000_000,
        ...defaults,
      },
    ])
    expect(projectDurationUs(project)).toBe(4_000_000)
  })

  test('maps timeline time to source time on later clips', () => {
    const project = splitClip(
      projectWith(videoAsset('a', 2_000_000), videoAsset('b', 4_000_000)),
      3_000_000,
      'clip-b2'
    )

    expect(project.clips[1]).toEqual({
      id: 'clip-b',
      assetId: 'b',
      inUs: 0,
      outUs: 1_000_000,
      ...defaults,
    })
  })

  test('leaves the project untouched too close to an edge', () => {
    const project = projectWith(videoAsset('a', 4_000_000))

    expect(splitClip(project, MIN_CLIP_US / 2, 'x')).toBe(project)
    expect(splitClip(project, 4_000_000 - MIN_CLIP_US / 2, 'x')).toBe(project)
  })
})

describe('trimClip', () => {
  test('never trims past the source media', () => {
    const project = trimClip(
      projectWith(videoAsset('a', 4_000_000)),
      'clip-a',
      'end',
      10_000_000
    )

    expect(project.clips[0]?.outUs).toBe(4_000_000)
  })

  test('keeps a minimum clip length', () => {
    const project = trimClip(
      projectWith(videoAsset('a', 4_000_000)),
      'clip-a',
      'start',
      10_000_000
    )

    expect(project.clips[0]?.inUs).toBe(4_000_000 - MIN_CLIP_US)
  })

  test('lets images grow without limit', () => {
    const project = trimClip(
      projectWith(imageAsset('img')),
      'clip-img',
      'end',
      10_000_000
    )

    expect(projectDurationUs(project)).toBe(IMAGE_CLIP_US + 10_000_000)
  })

  test('reports how far each edge can move', () => {
    const clip = {
      id: 'c',
      assetId: 'a',
      inUs: 1_000_000,
      outUs: 4_000_000,
      ...defaults,
    }
    const asset = videoAsset('a', 4_000_000)

    expect(trimRangeUs(clip, asset, 'start')).toEqual({
      minUs: -1_000_000,
      maxUs: 3_000_000 - MIN_CLIP_US,
    })
    expect(trimRangeUs(clip, asset, 'end')).toEqual({
      minUs: MIN_CLIP_US - 3_000_000,
      maxUs: 0,
    })
  })

  test('an image end can always move later', () => {
    const clip = {
      id: 'c',
      assetId: 'img',
      inUs: 0,
      outUs: IMAGE_CLIP_US,
      ...defaults,
    }

    expect(trimRangeUs(clip, imageAsset('img'), 'end').maxUs).toBe(
      Number.POSITIVE_INFINITY
    )
  })
})

describe('deleteClip and moveClip', () => {
  test('deleting closes the gap', () => {
    const project = deleteClip(
      projectWith(videoAsset('a', 1_000_000), videoAsset('b', 2_000_000)),
      'clip-a'
    )

    expect(layoutClips(project.clips)[0]?.startUs).toBe(0)
    expect(projectDurationUs(project)).toBe(2_000_000)
  })

  test('moves a clip to a new position', () => {
    const project = moveClip(
      projectWith(
        videoAsset('a', 1_000_000),
        videoAsset('b', 1_000_000),
        videoAsset('c', 1_000_000)
      ),
      'clip-c',
      0
    )

    expect(project.clips.map((clip) => clip.id)).toEqual([
      'clip-c',
      'clip-a',
      'clip-b',
    ])
  })
})

describe('layoutClips', () => {
  test('lays out the same clips once and recomputes after an edit', () => {
    const project = projectWith(
      videoAsset('a', 2_000_000),
      videoAsset('b', 3_000_000)
    )
    const placed = layoutClips(project.clips)

    expect(layoutClips(project.clips)).toBe(placed)
    expect(layoutClips([...project.clips])).not.toBe(placed)

    const trimmed = trimClip(project, 'clip-a', 'end', -1_000_000)
    expect(layoutClips(trimmed.clips)[1]?.startUs).toBe(1_000_000)
    expect(placed[1]?.startUs).toBe(2_000_000)
  })
})

describe('clipAtTime', () => {
  test('returns the last clip at the very end', () => {
    const project = projectWith(
      videoAsset('a', 1_000_000),
      videoAsset('b', 1_000_000)
    )

    expect(clipAtTime(project, 2_000_000)?.id).toBe('clip-b')
  })
})

describe('projectEndUs', () => {
  test('is the end of the longest track', () => {
    const project = projectWith(videoAsset('a', 2_000_000))
    const music = {
      id: 'music',
      assetId: 'song',
      startUs: 1_000_000,
      inUs: 500_000,
      outUs: 4_500_000,
      volume: 1,
      fadeInUs: 0,
      fadeOutUs: 0,
      track: 0,
    }

    expect(projectEndUs(project)).toBe(2_000_000)
    expect(projectEndUs({ ...project, audioClips: [music] })).toBe(5_000_000)
    expect(
      projectEndUs({
        ...project,
        overlays: [overlayOn('photo', 'photo', 1_000_000, 6_000_000)],
      })
    ).toBe(7_000_000)
    expect(
      projectEndUs({ ...project, texts: [textOverlay('t', 0, 3_000_000)] })
    ).toBe(3_000_000)
  })

  test('is zero without a main track', () => {
    expect(
      projectEndUs({
        ...projectWith(),
        texts: [textOverlay('t', 0, 3_000_000)],
      })
    ).toBe(0)
  })
})

describe('pruneAssets', () => {
  test('drops assets no clip uses', () => {
    const project = pruneAssets(
      deleteClip(
        projectWith(videoAsset('a', 1_000_000), videoAsset('b', 1_000_000)),
        'clip-b'
      )
    )

    expect(Object.keys(project.assets)).toEqual(['a'])
  })

  test('keeps an asset while any clip of it remains', () => {
    const project = pruneAssets(
      deleteClip(
        splitClip(projectWith(videoAsset('a', 2_000_000)), 1_000_000, 'split'),
        'clip-a'
      )
    )

    expect(Object.keys(project.assets)).toEqual(['a'])
  })

  test('returns the same project when every asset is used', () => {
    const project = projectWith(videoAsset('a', 1_000_000), imageAsset('b'))

    expect(pruneAssets(project)).toBe(project)
  })
})
