import { describe, expect, test } from 'bun:test'
import { reverseClip } from './clip-timing.ts'
import { moveClipToOverlay } from './clip-to-overlay.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Project } from './project.ts'
import {
  canStabilize,
  setClipStabilization,
  STABILIZE_LEVELS,
  stabilizationFileName,
  stabilizationKey,
  pendingStabilizations,
  stabilizationStatus,
  stabilizationTarget,
  stabilizationTargets,
  stabilizeLevelOf,
} from './stabilize.ts'
import { splitClip } from './timeline.ts'

const twoClips = () =>
  projectWith(videoAsset('a', 2_000_000), videoAsset('b', 1_000_000))

const firstClip = (project: Project) => {
  const [clip] = project.clips
  if (!clip) throw new Error('The project has no clips')
  return clip
}

const levelAt = (strength: number) =>
  stabilizeLevelOf(
    firstClip(setClipStabilization(twoClips(), 'clip-a', strength))
  )

const stabilized = () =>
  setClipStabilization(twoClips(), 'clip-a', STABILIZE_LEVELS.medium)

describe('setClipStabilization', () => {
  test('turns stabilization on for one clip', () => {
    expect(stabilized().clips.map((clip) => clip.stabilize ?? null)).toEqual([
      { strength: 0.6 },
      null,
    ])
  })

  test('turns it off with null or zero', () => {
    expect(
      setClipStabilization(stabilized(), 'clip-a', null).clips[0]?.stabilize
    ).toBeNull()
    expect(
      setClipStabilization(stabilized(), 'clip-a', 0).clips[0]?.stabilize
    ).toBeNull()
  })

  test('keeps the strength between 0 and 1, in hundredths', () => {
    expect(
      setClipStabilization(twoClips(), 'clip-a', 3).clips[0]?.stabilize
    ).toEqual({ strength: 1 })
    expect(
      setClipStabilization(twoClips(), 'clip-a', 0.456).clips[0]?.stabilize
    ).toEqual({ strength: 0.46 })
  })

  test('returns the same project when nothing changes', () => {
    const project = stabilized()

    expect(setClipStabilization(project, 'clip-a', 0.6)).toBe(project)
    expect(setClipStabilization(project, 'clip-b', null)).toBe(project)
    expect(setClipStabilization(project, 'missing', 1)).toBe(project)
  })

  test('leaves a photo alone', () => {
    const project = projectWith(imageAsset('photo'))

    expect(canStabilize(project, firstClip(project))).toBe(false)
    expect(setClipStabilization(project, 'clip-photo', 1)).toBe(project)
  })

  test('both halves of a split clip stay stabilized', () => {
    const project = splitClip(stabilized(), 1_000_000, 'tail')

    expect(project.clips.map((clip) => clip.stabilize ?? null)).toEqual([
      { strength: 0.6 },
      { strength: 0.6 },
      null,
    ])
  })

  test('a clip moved to an overlay loses its stabilization', () => {
    const overlay = moveClipToOverlay(stabilized(), 'clip-a', 'o1').overlays[0]

    expect(overlay && 'stabilize' in overlay).toBe(false)
  })

  test('round-trips both a stabilized clip and a clip without stabilization', () => {
    const decoded = decodeProject(encodeProject(stabilized()))
    const plain = decodeProject(encodeProject(twoClips()))

    expect(
      decoded._tag === 'Ok' && decoded.project.clips[0]?.stabilize
    ).toEqual({ strength: 0.6 })
    expect(plain._tag === 'Ok' && 'stabilize' in firstClip(plain.project)).toBe(
      false
    )
  })
})

test('a version 1 project opens with stabilization off', async () => {
  const decoded = decodeProject(
    await Bun.file(
      new URL(
        '../fixtures/projects/v1/two-clips-and-a-photo.json',
        import.meta.url
      )
    ).text()
  )
  if (decoded._tag !== 'Ok') throw new Error(decoded._tag)
  expect(stabilizeLevelOf(firstClip(decoded.project))).toBeNull()
})

describe('stabilizeLevelOf', () => {
  test('is null while stabilization is off', () => {
    expect(stabilizeLevelOf(firstClip(twoClips()))).toBeNull()
  })

  test('names the nearest level', () => {
    expect(levelAt(0.3)).toBe('low')
    expect(levelAt(0.5)).toBe('medium')
    expect(levelAt(0.95)).toBe('high')
  })
})

describe('stabilizationTargets', () => {
  test('is empty while no clip is stabilized', () => {
    expect(stabilizationTargets(twoClips())).toEqual([])
  })

  test('lists each asset and strength once', () => {
    const project = setClipStabilization(
      splitClip(stabilized(), 1_000_000, 'tail'),
      'clip-b',
      1
    )

    expect(
      stabilizationTargets(project).map((target) => [
        target.asset.id,
        target.strength,
        target.key,
      ])
    ).toEqual([
      ['a', 0.6, 'a.stab3-60'],
      ['b', 1, 'b.stab3-100'],
    ])
  })

  test('a reversed clip is stabilized on its reversed file', () => {
    const project = reverseClip(
      stabilized(),
      'clip-a',
      videoAsset('a-reversed', 2_000_000),
      { inUs: 0, outUs: 2_000_000 }
    )

    expect(stabilizationTargets(project).map((target) => target.key)).toEqual([
      stabilizationKey('a-reversed', 0.6),
    ])
  })
})

const target = () => stabilizationTarget(stabilized(), firstClip(stabilized()))

const NOTHING = { uris: {}, unavailable: [], unanalyzed: [], analyzed: [] }

describe('stabilizationStatus', () => {
  test('is off for a clip that is not stabilized', () => {
    expect(
      stabilizationStatus(
        NOTHING,
        stabilizationTarget(twoClips(), firstClip(twoClips()))
      )
    ).toBe('off')
  })

  test('is analyzing until the stabilization file exists', () => {
    expect(stabilizationStatus(NOTHING, target())).toBe('analyzing')
    expect(
      stabilizationStatus(
        { ...NOTHING, uris: { 'a.stab3-60': 'file:///a.stab3-60.json' } },
        target()
      )
    ).toBe('ready')
  })

  test('is ready while another level of an analyzed asset is smoothed, never analyzing again', () => {
    expect(stabilizationStatus({ ...NOTHING, analyzed: ['a'] }, target())).toBe(
      'ready'
    )
  })

  test('waits for the user when the asset has no motion track', () => {
    expect(
      stabilizationStatus({ ...NOTHING, unanalyzed: ['a'] }, target())
    ).toBe('needsAnalysis')
  })

  test('is unavailable when the asset could not be analyzed', () => {
    expect(
      stabilizationStatus(
        { ...NOTHING, unavailable: ['a'], unanalyzed: ['a'] },
        target()
      )
    ).toBe('unavailable')
  })
})

describe('pendingStabilizations', () => {
  test('lists the stabilized clips an export would show unstabilized', () => {
    const project = stabilized()

    expect(pendingStabilizations(project, NOTHING)).toHaveLength(1)
    expect(
      pendingStabilizations(project, { ...NOTHING, unanalyzed: ['a'] })
    ).toHaveLength(1)
    expect(
      pendingStabilizations(project, { ...NOTHING, analyzed: ['a'] })
    ).toHaveLength(1)
    expect(
      pendingStabilizations(project, { ...NOTHING, unavailable: ['a'] })
    ).toEqual([])
    expect(
      pendingStabilizations(project, {
        ...NOTHING,
        uris: { 'a.stab3-60': 'file:///a.stab3-60.json' },
      })
    ).toEqual([])
  })
})

describe('stabilizationKey', () => {
  test('names the file after its asset, the file version and the strength', () => {
    expect(stabilizationKey('a', 0.3)).toBe('a.stab3-30')
  })
})

describe('stabilizationFileName', () => {
  test('names the file after the estimator too, so a new estimator never adopts an old file', () => {
    expect(stabilizationFileName('a.stab3-60', 'android2')).toBe(
      'a.stab3-60-android2-motion3.json'
    )
    expect(stabilizationFileName('a.stab3-60', 'android1')).not.toBe(
      stabilizationFileName('a.stab3-60', 'android2')
    )
  })
})
