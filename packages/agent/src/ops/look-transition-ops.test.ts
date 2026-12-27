import { expect, test } from 'bun:test'
import { addImported, createProject } from '@trimo/core'
import { videoAsset } from '../fixtures.test-support.ts'
import { handleLookTransition } from './look-transition-ops.ts'

const asset = videoAsset()
const ids = ['clip', 'second']
const project = addImported(
  createProject({ id: 'p', name: 'p', now: 0 }),
  [asset, { ...asset, id: 'b' }],
  () => ids.shift()!
)

test('set_clip_look applies a filter and effect', () => {
  const changed = handleLookTransition(project, {
    op: 'set_clip_look',
    clipId: 'clip',
    filter: 'warm',
    effect: 'glitch',
  })
  expect(changed.clips[0]).toMatchObject({
    filter: 'warm',
    effect: { kind: 'glitch' },
  })
})

test('set_clip_look places a mask, keeps it through other edits and removes it', () => {
  const mask = {
    shape: 'linear',
    feather: 0.8,
    invert: false,
    y: 0.7,
    rotation: 10,
  } as const
  const masked = handleLookTransition(project, {
    op: 'set_clip_look',
    clipId: '*',
    mask,
  })
  expect(masked.clips.map((clip) => clip.mask)).toEqual([mask, mask])
  expect(
    handleLookTransition(masked, {
      op: 'set_clip_look',
      clipId: 'clip',
      filter: 'warm',
    }).clips[0]?.mask
  ).toEqual(mask)
  const cleared = handleLookTransition(masked, {
    op: 'set_clip_look',
    clipId: 'clip',
    mask: null,
  })
  expect(cleared.clips[0]?.mask ?? null).toBeNull()
  expect(cleared.clips[1]?.mask).toEqual(mask)
})

test('set_transition applies to a clip and its neighbor', () => {
  const changed = handleLookTransition(project, {
    op: 'set_transition',
    clipId: '*',
    transition: { kind: 'wipe' },
  })
  expect(changed.clips[0]?.transition).toMatchObject({ kind: 'wipe' })
})

test('set_clip_framing changes transform', () => {
  const changed = handleLookTransition(project, {
    op: 'set_clip_framing',
    clipId: 'clip',
    transform: { x: 0.25 },
  })
  expect(changed.clips[0]?.transform.x).toBe(0.25)
})

test('set_clip_animation sets an entrance animation', () => {
  expect(
    handleLookTransition(project, {
      op: 'set_clip_animation',
      clipId: 'clip',
      phase: 'in',
      animation: { kind: 'zoomIn' },
    }).clips[0]?.animIn?.kind
  ).toBe('zoomIn')
})
