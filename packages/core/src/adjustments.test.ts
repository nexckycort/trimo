import { describe, expect, test } from 'bun:test'
import { toEngineTimeline } from './engine.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import {
  ADJUSTMENT_KEYS,
  adjustmentRange,
  isNeutral,
  NEUTRAL_ADJUSTMENTS,
  setAdjustment,
  setAdjustments,
  setAdjustmentsForAllClips,
} from './look.ts'
import { decodeProject, encodeProject } from './project-file.ts'

const clip = { kind: 'clip', id: 'clip-a' } as const

const twoClips = () =>
  projectWith(videoAsset('a', 2_000_000), videoAsset('b', 1_000_000))

const graded = {
  ...NEUTRAL_ADJUSTMENTS,
  exposure: 0.4,
  shadows: 0.2,
  sharpen: 0.5,
}

describe('the new adjustments', () => {
  test('sharpen and fade only go from 0 to 1', () => {
    const project = setAdjustment(
      setAdjustment(twoClips(), clip, 'sharpen', -0.5),
      clip,
      'fade',
      3
    )

    expect(adjustmentRange('sharpen')).toBe('unit')
    expect(adjustmentRange('highlights')).toBe('signed')
    expect(project.clips[0]?.adjust).toMatchObject({ sharpen: 0, fade: 1 })
  })

  test('exposure, highlights and shadows go from -1 to 1', () => {
    const project = (['exposure', 'highlights', 'shadows'] as const).reduce(
      (current, key) => setAdjustment(current, clip, key, -4),
      twoClips()
    )

    expect(project.clips[0]?.adjust).toMatchObject({
      exposure: -1,
      highlights: -1,
      shadows: -1,
    })
  })

  test('any of them makes the look non-neutral', () => {
    expect(
      ADJUSTMENT_KEYS.every(
        (key) => !isNeutral({ ...NEUTRAL_ADJUSTMENTS, [key]: 0.5 })
      )
    ).toBe(true)
  })

  test('reach the engine timeline', () => {
    const project = setAdjustments(twoClips(), clip, graded)

    expect(toEngineTimeline(project).segments[0]?.adjust).toEqual(graded)
  })
})

describe('setAdjustments', () => {
  test('replaces every value at once', () => {
    const project = setAdjustments(twoClips(), clip, graded)

    expect(project.clips[0]?.adjust).toEqual(graded)
  })

  test('returns the same project when nothing changes', () => {
    const project = setAdjustments(twoClips(), clip, graded)

    expect(setAdjustments(project, clip, { ...graded })).toBe(project)
  })
})

describe('setAdjustmentsForAllClips', () => {
  test('copies the adjustments onto every main clip', () => {
    const project = setAdjustmentsForAllClips(twoClips(), graded)

    expect(project.clips.map((item) => item.adjust)).toEqual([graded, graded])
  })

  test('keeps clips that already match by reference', () => {
    const before = setAdjustments(twoClips(), clip, graded)
    const after = setAdjustmentsForAllClips(before, graded)

    expect(after.clips[0]).toBe(before.clips[0])
    expect(after.clips[1]?.adjust).toEqual(graded)
  })

  test('returns the same project when every clip already matches', () => {
    const project = twoClips()

    expect(setAdjustmentsForAllClips(project, NEUTRAL_ADJUSTMENTS)).toBe(
      project
    )
  })
})

const fixture = () =>
  Bun.file(
    new URL(
      '../fixtures/projects/v2/adjusted-clip-and-overlay.json',
      import.meta.url
    )
  ).text()

describe('project files saved before the new adjustments', () => {
  test('open with the new adjustments at zero', async () => {
    const decoded = decodeProject(await fixture())
    if (decoded._tag !== 'Ok') throw new Error(decoded._tag)

    expect(decoded.migratedFrom).toBeNull()
    expect(decoded.project.clips[0]?.adjust).toEqual({
      ...NEUTRAL_ADJUSTMENTS,
      contrast: 0.3,
      vignette: 0.5,
    })
    expect(decoded.project.overlays[0]?.adjust).toEqual({
      ...NEUTRAL_ADJUSTMENTS,
      temperature: -0.4,
    })
  })

  test('save every key again', async () => {
    const decoded = decodeProject(await fixture())
    if (decoded._tag !== 'Ok') throw new Error(decoded._tag)
    const saved = JSON.parse(encodeProject(decoded.project))

    expect(Object.keys(saved.clips[0].adjust)).toEqual([...ADJUSTMENT_KEYS])
  })

  test('an out-of-range new key is corrupt', async () => {
    const json = (await fixture()).replace(
      '"contrast": 0.3,',
      '"contrast": 0.3, "sharpen": -0.5,'
    )

    expect(decodeProject(json)._tag).toBe('Corrupt')
  })
})
