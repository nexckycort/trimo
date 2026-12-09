import { expect, test } from 'bun:test'
import { addImported, createProject, type Asset } from '@trimo/core'
import { handleLookTransition } from './look-transition-ops.ts'

const asset: Asset = {
  id: 'a',
  uri: 'a',
  kind: 'video',
  durationUs: 8_000_000,
  width: 100,
  height: 100,
}
const project = addImported(
  createProject({ id: 'p', name: 'p', now: 0 }),
  [asset, { ...asset, id: 'b' }],
  () => 'clip'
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
