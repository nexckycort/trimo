import { describe, expect, test } from 'bun:test'
import {
  DEFAULT_EFFECT_INTENSITY,
  EFFECT_KINDS,
  setClipEffect,
  setClipEffectIntensity,
  setEffectForAllClips,
} from './effects.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import { EffectKind } from './project.ts'
import { splitClip } from './timeline.ts'

const twoClips = () =>
  projectWith(videoAsset('a', 1_000_000), videoAsset('b', 1_000_000))

const glitched = () => setClipEffect(twoClips(), 'clip-a', 'glitch')

describe('EFFECT_KINDS', () => {
  test('lists every effect kind once', () => {
    expect(EFFECT_KINDS.toSorted()).toEqual(EffectKind.literals.toSorted())
  })
})

describe('setClipEffect', () => {
  test('sets the effect of one clip at the default intensity', () => {
    const project = glitched()

    expect(project.clips.map((clip) => clip.effect ?? null)).toEqual([
      { kind: 'glitch', intensity: DEFAULT_EFFECT_INTENSITY },
      null,
    ])
  })

  test('clears the effect with null', () => {
    expect(
      setClipEffect(glitched(), 'clip-a', null).clips[0]?.effect
    ).toBeNull()
  })

  test('choosing another effect resets its intensity', () => {
    const strong = setClipEffectIntensity(glitched(), 'clip-a', 1)

    expect(setClipEffect(strong, 'clip-a', 'vhs').clips[0]?.effect).toEqual({
      kind: 'vhs',
      intensity: DEFAULT_EFFECT_INTENSITY,
    })
  })

  test('keeps the intensity when the same effect is chosen again', () => {
    const strong = setClipEffectIntensity(glitched(), 'clip-a', 1)

    expect(setClipEffect(strong, 'clip-a', 'glitch')).toBe(strong)
  })

  test('returns the same project for a missing clip or no change', () => {
    const project = twoClips()

    expect(setClipEffect(project, 'missing', 'shake')).toBe(project)
    expect(setClipEffect(project, 'clip-a', null)).toBe(project)
  })

  test('keeps the untouched clips by reference', () => {
    const before = twoClips()

    expect(setClipEffect(before, 'clip-a', 'mirror').clips[1]).toBe(
      before.clips[1]
    )
  })
})

describe('setClipEffectIntensity', () => {
  test('clamps the intensity to 0..1', () => {
    expect(
      setClipEffectIntensity(glitched(), 'clip-a', 4).clips[0]?.effect
        ?.intensity
    ).toBe(1)
    expect(
      setClipEffectIntensity(glitched(), 'clip-a', -1).clips[0]?.effect
        ?.intensity
    ).toBe(0)
  })

  test('does nothing on a clip without an effect', () => {
    const project = twoClips()

    expect(setClipEffectIntensity(project, 'clip-b', 0.5)).toBe(project)
  })

  test('returns the same project when the intensity is unchanged', () => {
    const project = glitched()

    expect(
      setClipEffectIntensity(project, 'clip-a', DEFAULT_EFFECT_INTENSITY)
    ).toBe(project)
  })
})

describe('setEffectForAllClips', () => {
  test('gives every clip the same effect', () => {
    const effect = { kind: 'vignette', intensity: 0.4 } as const
    const project = setEffectForAllClips(glitched(), effect)

    expect(project.clips.map((clip) => clip.effect)).toEqual([effect, effect])
  })

  test('clears every effect with null', () => {
    const project = setEffectForAllClips(glitched(), null)

    expect(project.clips.map((clip) => clip.effect ?? null)).toEqual([
      null,
      null,
    ])
  })

  test('returns the same project when nothing changes', () => {
    const project = twoClips()

    expect(setEffectForAllClips(project, null)).toBe(project)
  })
})

describe('effects in a project', () => {
  test('survive saving and loading', () => {
    const project = setClipEffectIntensity(glitched(), 'clip-a', 0.25)
    const decoded = decodeProject(encodeProject(project))

    expect(decoded._tag === 'Ok' && decoded.project).toEqual(project)
  })

  test('an unknown kind makes the file corrupt', () => {
    const project = glitched()
    const json = encodeProject(project).replace('"glitch"', '"warp"')

    expect(decodeProject(json)._tag).toBe('Corrupt')
  })

  test('both halves of a split clip keep the effect', () => {
    const project = splitClip(glitched(), 500_000, 'tail')

    expect(project.clips.slice(0, 2).map((clip) => clip.effect)).toEqual([
      { kind: 'glitch', intensity: DEFAULT_EFFECT_INTENSITY },
      { kind: 'glitch', intensity: DEFAULT_EFFECT_INTENSITY },
    ])
  })
})
