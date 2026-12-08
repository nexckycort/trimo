import { describe, expect, test } from 'bun:test'
import { createProject, type Asset } from '@trimo/core'
import { applyEdits } from './apply-edits.ts'

const project = createProject({ id: 'p', name: 'P', now: 0 })
const asset: Asset = {
  id: 'a',
  uri: 'media/a.mp4',
  kind: 'video',
  durationUs: 8_000_000,
  width: 1920,
  height: 1080,
}
const context = { media: () => asset, newId: () => 'new' }

describe('applyEdits', () => {
  test('applies edits in order and records created clips', () => {
    const result = applyEdits(
      project,
      [
        { op: 'add_clip', media: { assetId: 'a' }, id: 'clip' },
        { op: 'trim_clip', clipId: 'clip', edge: 'start', deltaUs: 1_000_000 },
      ],
      context
    )
    expect(result._tag).toBe('Applied')
    if (result._tag === 'Applied') {
      expect(result.project.clips[0]?.inUs).toBe(1_000_000)
      expect(result.created).toEqual([{ index: 0, kind: 'clip', id: 'clip' }])
    }
  })

  test('rejects missing targets, duplicate ids, and unresolved media', () => {
    expect(
      applyEdits(
        project,
        [{ op: 'move_clip', clipId: 'missing', toIndex: 0 }],
        context
      )
    ).toMatchObject({ _tag: 'Rejected', code: 'not_found' })
    const added = applyEdits(
      project,
      [{ op: 'add_clip', media: { assetId: 'a' }, id: 'clip' }],
      context
    )
    expect(
      applyEdits(
        project,
        [
          { op: 'add_clip', media: { assetId: 'a' }, id: 'clip' },
          { op: 'add_clip', media: { assetId: 'a' }, id: 'clip' },
        ],
        context
      )
    ).toMatchObject({ _tag: 'Rejected', code: 'duplicate_id' })
    expect(
      applyEdits(project, [{ op: 'add_clip', media: { assetId: 'nope' } }], {
        ...context,
        media: () => undefined,
      })
    ).toMatchObject({ _tag: 'Rejected', code: 'not_found' })
    expect(added._tag).toBe('Applied')
  })

  test('tracks unchanged operations and rejects them in strict mode', () => {
    const op = { op: 'split_clip' as const, atUs: 0, newClipId: 'tail' }
    expect(applyEdits(project, [op], context)).toMatchObject({
      _tag: 'Applied',
      unchanged: [0],
    })
    expect(applyEdits(project, [op], context, true)).toMatchObject({
      _tag: 'Rejected',
      code: 'invalid',
      index: 0,
    })
  })
})
