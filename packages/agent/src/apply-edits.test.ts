import { describe, expect, test } from 'bun:test'
import {
  commit,
  createHistory,
  createProject,
  addImported,
  undo,
  type Asset,
} from '@trimo/core'
import { applyEdits, checkTargets } from './apply-edits.ts'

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

test('a multi-op batch creates one history step', async () => {
  const result = applyEdits(
    project,
    [
      { op: 'add_clip', media: { assetId: 'a' }, id: 'clip' },
      { op: 'trim_clip', clipId: 'clip', edge: 'start', deltaUs: 1_000_000 },
    ],
    context
  )
  if (result._tag !== 'Applied') throw new Error(result.message)
  const history = commit(createHistory(project), result.project)
  expect(history.past).toHaveLength(1)
  expect(undo(history).present).toBe(project)
})

test('checkTargets recognizes ids created earlier in the batch', async () => {
  expect(
    checkTargets(project, [
      { op: 'add_clip', id: 'new-clip', media: { assetId: 'a' } },
      { op: 'move_clip', clipId: 'new-clip', toIndex: 0 },
    ])
  ).toEqual([])
  expect(
    checkTargets(project, [{ op: 'move_clip', clipId: 'missing', toIndex: 0 }])
  ).toMatchObject([{ code: 'not_found' }])
})

test('records every generated id and validates targets against their lane', () => {
  const withClip = addImported(project, [asset], () => 'clip')
  const text = applyEdits(
    withClip,
    [{ op: 'add_text', text: 'Title', startUs: 0, id: 'title' }],
    context
  )
  expect(text).toMatchObject({
    _tag: 'Applied',
    created: [{ index: 0, kind: 'text', id: 'title' }],
  })
  expect(
    checkTargets(project, [{ op: 'update_text', textId: 'clip' }])
  ).toMatchObject([{ code: 'not_found' }])
})
test('checkTargets accepts transition deletion by its clip id', () => {
  const withClip = addImported(project, [asset], () => 'clip')
  expect(
    checkTargets(withClip, [
      { op: 'delete_item', kind: 'transition', id: 'clip' },
    ])
  ).toEqual([])
})
test('checkTargets tracks ids created by clip_to_overlay and extract_audio', () => {
  const withClip = addImported(project, [asset], () => 'clip')
  expect(
    checkTargets(withClip, [
      { op: 'clip_to_overlay', clipId: 'clip', overlayId: 'ov' },
      { op: 'update_overlay', overlayId: 'ov' },
      { op: 'extract_audio', clipId: 'clip', audioId: 'ea' },
      { op: 'update_audio', audioId: 'ea' },
    ])
  ).toEqual([])
})
test('rejects duplicate ids created by clip_to_overlay and extract_audio', () => {
  const withClip = addImported(project, [asset], () => 'clip')
  expect(
    applyEdits(
      withClip,
      [{ op: 'clip_to_overlay', clipId: 'clip', overlayId: 'clip' }],
      context
    )
  ).toMatchObject({ _tag: 'Rejected', code: 'duplicate_id' })
  expect(
    applyEdits(
      withClip,
      [{ op: 'extract_audio', clipId: 'clip', audioId: 'clip' }],
      context
    )
  ).toMatchObject({ _tag: 'Rejected', code: 'duplicate_id' })
})
