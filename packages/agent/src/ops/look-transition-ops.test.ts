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
