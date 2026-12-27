import { describe, expect, test } from 'bun:test'
import {
  commit,
  createHistory,
  createProject,
  addImported,
  setClipSpeed,
  type Asset,
} from '@trimo/core'
import { applyEdits, checkTargets } from './apply-edits.ts'
import { videoAsset } from './fixtures.test-support.ts'

const project = createProject({ id: 'p', name: 'P', now: 0 })
const asset = videoAsset('a', 'media/a.mp4', 1920, 1080)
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
    checkTargets(withClip, [{ op: 'update_text', textId: 'clip' }])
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

test('deleted ids reject later edits and can be reused', () => {
  const base = addImported(project, [asset], () => 'c')
  const remove = { op: 'delete_item', kind: 'clip', id: 'c' } as const
  expect(
    applyEdits(
      base,
      [remove, { op: 'update_clip', clipId: 'c', volume: 0 }],
      context
    )
  ).toMatchObject({ _tag: 'Rejected', index: 1, code: 'not_found' })
  expect(
    applyEdits(
      base,
      [
        remove,
        { op: 'add_clip', id: 'c', media: { assetId: 'a' } },
        { op: 'update_clip', clipId: 'c', volume: 0 },
      ],
      context
    )
  ).toMatchObject({
    _tag: 'Applied',
    created: [{ index: 1, id: 'c' }],
    project: { clips: [{ id: 'c', volume: 0 }] },
  })
})

test('clip range updates shift keyframes and preserve identity on unchanged volume', () => {
  const base = addImported(project, [asset], () => 'c')
  const update = { op: 'update_clip', clipId: 'c' } as const
  const noop = applyEdits(base, [{ ...update, volume: 1 }], context)
  if (noop._tag !== 'Applied') throw new Error(noop.message)
  expect(noop.unchanged).toEqual([0])
  expect(noop.project).toBe(base)
  const history = createHistory(base)
  expect(commit(history, noop.project)).toBe(history)
  expect(
    applyEdits(base, [{ ...update, volume: 1 }], context, true)
  ).toMatchObject({ _tag: 'Rejected' })
  expect(
    applyEdits(
      base,
      [
        {
          op: 'set_keyframe',
          target: { kind: 'clip', id: 'c' },
          atUs: 2000000,
        },
        { ...update, inUs: 1000000 },
      ],
      context
    )
  ).toMatchObject({
    _tag: 'Applied',
    project: { clips: [{ keyframes: [{ offsetUs: 1000000 }] }] },
  })
})

test('source range validation rejects inverted, short and out-of-source edits on all media lanes', () => {
  const base = addImported(project, [asset], () => 'c')
  for (const range of [
    { inUs: 7000000, outUs: 1000000 },
    { outUs: 1 },
    { outUs: 20000000 },
  ]) {
    for (const ops of [
      [{ op: 'update_clip', clipId: 'c', ...range }],
      [
        { op: 'add_overlay', id: 'o', startUs: 0, media: { assetId: 'a' } },
        { op: 'update_overlay', overlayId: 'o', ...range },
      ],
      [
        { op: 'add_audio', id: 's', startUs: 0, media: { assetId: 's' } },
        { op: 'update_audio', audioId: 's', ...range },
      ],
    ] as const) {
      expect(
        applyEdits(base, ops, {
          ...context,
          media: (ref) =>
            'assetId' in ref && ref.assetId === 's'
              ? { ...asset, id: 's', kind: 'audio' }
              : asset,
        })
      ).toMatchObject({ _tag: 'Rejected', code: 'invalid' })
    }
  }
})

const generatedIds = () => {
  let count = 0
  return () => `generated-${++count}`
}

test('reports the ids each edit adds to each lane of a mixed batch', () => {
  const base = addImported(project, [asset], () => 'c')
  const ops: Parameters<typeof applyEdits>[1] = [
    { op: 'add_clip', id: 'k', media: { assetId: 'a' } },
    { op: 'split_clip', atUs: 1_000_000 },
    { op: 'duplicate_clip', clipId: 'k', newClipId: 'k2' },
    { op: 'trim_clip', clipId: 'k2', edge: 'end', deltaUs: -1_000_000 },
    { op: 'move_clip', clipId: 'k2', toIndex: 0 },
    { op: 'update_clip', clipId: 'c', volume: 1 },
    { op: 'add_text', id: 't', text: 'Title', startUs: 0 },
    { op: 'duplicate_text', textId: 't' },
    { op: 'delete_item', kind: 'text', id: 't' },
    { op: 'add_text', id: 't', text: 'Again', startUs: 0 },
    {
      op: 'set_captions',
      cues: [
        { text: 'One', startUs: 0, endUs: 1_000_000 },
        { text: 'Two', startUs: 1_000_000, endUs: 2_000_000 },
      ],
    },
    { op: 'add_filter_segment', kind: 'mono', startUs: 0 },
    { op: 'extract_audio', clipId: 'k', audioId: 'x' },
    { op: 'clip_to_overlay', clipId: 'k2', overlayId: 'o' },
  ]
  const run = (count: number) => {
    const outcome = applyEdits(base, ops.slice(0, count), {
      ...context,
      newId: generatedIds(),
    })
    if (outcome._tag !== 'Applied') throw new Error(outcome.message)
    return outcome
  }
  const lanes = (count: number) => {
    const current = run(count).project
    return [
      ...current.clips.map((item) => ({ kind: 'clip', id: item.id })),
      ...current.overlays.map((item) => ({ kind: 'overlay', id: item.id })),
      ...current.texts.map((item) => ({ kind: 'text', id: item.id })),
      ...current.audioClips.map((item) => ({ kind: 'audio', id: item.id })),
      ...(current.filters ?? []).map((item) => ({
        kind: 'filter',
        id: item.id,
      })),
    ]
  }
  const created = run(ops.length).created
  expect(created).toEqual(
    ops.flatMap((_, index) => {
      const before = lanes(index)
      return lanes(index + 1)
        .filter(
          (item) =>
            !before.some((old) => old.kind === item.kind && old.id === item.id)
        )
        .map((item) => ({ index, ...item }))
    })
  )
  expect(created.map((item) => `${item.index} ${item.kind}`)).toEqual([
    '0 clip',
    '1 clip',
    '2 clip',
    '6 text',
    '7 text',
    '9 text',
    '10 text',
    '10 text',
    '11 filter',
    '12 audio',
    '13 overlay',
  ])
})

test('rejects an explicit id that an earlier edit generated in any lane', () => {
  const base = addImported(project, [asset], () => 'c')
  const media = { assetId: 'a' }
  for (const first of [
    { op: 'add_clip', media },
    { op: 'add_overlay', media, startUs: 0 },
    { op: 'add_text', text: 'Title', startUs: 0 },
    { op: 'extract_audio', clipId: 'c' },
  ] as const) {
    for (const second of [
      { op: 'add_clip', media, id: 'generated-1' },
      { op: 'split_clip', atUs: 1_000_000, newClipId: 'generated-1' },
    ] as const) {
      expect(
        applyEdits(base, [first, second], {
          ...context,
          newId: generatedIds(),
        })
      ).toEqual({
        _tag: 'Rejected',
        index: 1,
        code: 'duplicate_id',
        message: 'Id generated-1 already exists',
      })
    }
  }
})

const visualAdds = [
  { op: 'add_clip', id: 'new-clip', media: { assetId: 'a' } },
  {
    op: 'add_overlay',
    id: 'new-overlay',
    media: { assetId: 'a' },
    startUs: 2_000_000,
  },
] as const

test('strict batches reject invalid visual additions without applying earlier edits', () => {
  const base = addImported(project, [asset], () => 'c')
  for (const add of visualAdds) {
    for (const range of [
      { inUs: 7_000_000, outUs: 1_000_000 },
      { inUs: 7_900_001 },
      { outUs: 8_000_001 },
    ]) {
      expect(
        applyEdits(
          base,
          [
            { op: 'update_clip', clipId: 'c', volume: 0 },
            { ...add, ...range },
          ],
          context,
          true
        )
      ).toEqual({
        _tag: 'Rejected',
        index: 1,
        code: 'invalid',
        message: 'Invalid source range',
      })
    }
  }
  expect(base.clips).toMatchObject([{ id: 'c', volume: 1 }])
  expect(base.overlays).toEqual([])
})

test('visual additions preserve valid video ranges and allow extending still images', () => {
  const base = addImported(project, [asset], () => 'c')
  const image: Asset = { ...asset, id: 'i', kind: 'image', durationUs: 0 }
  for (const { source, range } of [
    { source: asset, range: { inUs: 7_900_000, outUs: 8_000_000 } },
    { source: image, range: { inUs: 4_000_000, outUs: 5_000_000 } },
  ]) {
    const result = applyEdits(
      base,
      visualAdds.map((add) => ({
        ...add,
        media: { assetId: source.id },
        ...range,
      })),
      { ...context, media: () => source },
      true
    )
    expect(result).toMatchObject({
      _tag: 'Applied',
      project: {
        clips: [{ id: 'c' }, { id: 'new-clip', ...range }],
        overlays: [{ id: 'new-overlay', startUs: 2_000_000, ...range }],
      },
    })
  }
})

test('validates the final clip duration when range and speed change together', () => {
  const base = addImported(project, [asset], () => 'c')
  const fast = setClipSpeed(base, 'c', 2)
  const short = {
    op: 'update_clip',
    clipId: 'c',
    inUs: 0,
    outUs: 150_000,
  } as const
  expect(
    applyEdits(fast, [{ ...short, speed: 1 }], context, true)
  ).toMatchObject({
    _tag: 'Applied',
    project: { clips: [{ inUs: 0, outUs: 150_000, speed: 1 }] },
  })
  expect(
    applyEdits(
      base,
      [
        { op: 'update_clip', clipId: 'c', volume: 0 },
        { ...short, speed: 2 },
      ],
      context,
      true
    )
  ).toEqual({
    _tag: 'Rejected',
    index: 1,
    code: 'invalid',
    message: 'Invalid source range',
  })
  expect(base.clips).toMatchObject([
    { inUs: 0, outUs: 8_000_000, speed: 1, volume: 1 },
  ])
})

test('applies disjoint source ranges atomically on all media lanes', () => {
  const base = addImported(project, [asset], () => 'c')
  const oldRange = { inUs: 5_000_000, outUs: 6_000_000 }
  const newRange = { inUs: 1_000_000, outUs: 2_000_000 }
  const result = applyEdits(
    base,
    [
      { op: 'add_overlay', id: 'o', startUs: 0, media: { assetId: 'a' } },
      { op: 'add_audio', id: 's', startUs: 0, media: { assetId: 's' } },
      { op: 'update_clip', clipId: 'c', ...oldRange },
      { op: 'update_overlay', overlayId: 'o', ...oldRange },
      { op: 'update_audio', audioId: 's', ...oldRange },
      { op: 'update_clip', clipId: 'c', ...newRange },
      { op: 'update_overlay', overlayId: 'o', ...newRange },
      { op: 'update_audio', audioId: 's', ...newRange },
    ],
    {
      ...context,
      media: (ref) =>
        'assetId' in ref && ref.assetId === 's'
          ? { ...asset, id: 's', kind: 'audio' }
          : asset,
    },
    true
  )
  expect(result).toMatchObject({
    _tag: 'Applied',
    project: {
      clips: [newRange],
      overlays: [{ ...newRange, startUs: 0 }],
      audioClips: [{ ...newRange, startUs: 0 }],
    },
  })
})

const loaded = addImported(project, [asset], () => 'clip')
const rejected = (op: Parameters<typeof applyEdits>[1][number]) =>
  applyEdits(loaded, [op], context)

describe('rough-cut edits', () => {
  const silences = [{ startUs: 1_000_000, endUs: 2_000_000 }]

  test('remove_silences reports the clips it creates', () => {
    const result = applyEdits(
      loaded,
      [{ op: 'remove_silences', assetId: 'a', silences, paddingUs: 0 }],
      { ...context, newId: () => 'piece' }
    )
    expect(result).toMatchObject({
      _tag: 'Applied',
      created: [{ index: 0, kind: 'clip', id: 'piece' }],
    })
  })

  test('remove_silences rejects unknown clips, assets and empty ranges', () => {
    expect(
      rejected({
        op: 'remove_silences',
        assetId: 'a',
        silences,
        clipIds: ['x'],
      })
    ).toMatchObject({ _tag: 'Rejected', code: 'not_found' })
    expect(
      rejected({ op: 'remove_silences', assetId: 'zzz', silences })
    ).toMatchObject({ _tag: 'Rejected', code: 'not_found' })
    expect(
      rejected({
        op: 'remove_silences',
        assetId: 'a',
        silences: [{ startUs: 5, endUs: 5 }],
      })
    ).toMatchObject({ _tag: 'Rejected', code: 'invalid' })
  })

  test('snap_cuts_to_beat without a cut near a marker is unchanged', () => {
    expect(
      applyEdits(loaded, [{ op: 'snap_cuts_to_beat' }], context)
    ).toMatchObject({ _tag: 'Applied', unchanged: [0] })
  })
})
