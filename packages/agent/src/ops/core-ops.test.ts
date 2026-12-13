import { expect, test } from 'bun:test'
import { addImported, createProject, trimClip, type Asset } from '@trimo/core'
import { handleCoreOp } from './core-ops.ts'

const asset: Asset = {
  id: 'a',
  uri: 'a',
  kind: 'video',
  durationUs: 8_000_000,
  width: 100,
  height: 100,
}
const project = createProject({ id: 'p', name: 'p', now: 0 })
const media = () => asset
const newId = () => 'new'

test('add_media imports resolved assets', () =>
  expect(
    handleCoreOp(
      project,
      { op: 'add_media', media: [{ assetId: 'a' }] },
      media,
      newId
    ).clips
  ).toHaveLength(1))
test('update_clip applies speed and volume', () => {
  const withClip = addImported(project, [asset], () => 'c')
  const updated = handleCoreOp(
    withClip,
    { op: 'update_clip', clipId: 'c', speed: 2, volume: 0.5 },
    media,
    newId
  )
  expect(updated.clips[0]).toMatchObject({ speed: 2, volume: 0.5 })
})
test('update_clip sets noise reduction and voice enhancement', () => {
  const withClip = addImported(project, [asset], () => 'c')
  const cleaned = handleCoreOp(
    withClip,
    { op: 'update_clip', clipId: 'c', noiseReduction: 0.6, enhanceVoice: true },
    media,
    newId
  )
  expect(cleaned.clips[0]).toMatchObject({
    noiseReduction: 0.6,
    enhanceVoice: true,
  })
  const cleared = handleCoreOp(
    cleaned,
    { op: 'update_clip', clipId: 'c', noiseReduction: 0, enhanceVoice: false },
    media,
    newId
  )
  expect(cleared.clips[0]).toEqual(withClip.clips[0])
})
test('update_clip can move a trimmed window beyond its old end', () => {
  const trimmed = trimClip(
    trimClip(
      addImported(project, [asset], () => 'c'),
      'c',
      'start',
      1_000_000
    ),
    'c',
    'end',
    -6_000_000
  )
  const updated = handleCoreOp(
    trimmed,
    { op: 'update_clip', clipId: 'c', inUs: 5_000_000, outUs: 6_000_000 },
    media,
    newId
  )
  expect(updated.clips[0]).toMatchObject({ inUs: 5_000_000, outUs: 6_000_000 })
})
test.each([
  [1_000_000, 2_000_000, 5_000_000, 6_000_000],
  [5_000_000, 6_000_000, 1_000_000, 2_000_000],
])(
  'update_clip assigns reversed range %s–%s to %s–%s',
  (inUs, outUs, nextIn, nextOut) => {
    const normal = addImported(project, [asset], () => 'c')
    const original = normal.clips[0]
    if (!original) throw new Error('Expected the imported clip')
    const reversed = {
      ...normal,
      clips: normal.clips.map((clip) => ({
        ...clip,
        reversed: { assetId: 'a', inUs: 0, outUs: 8_000_000 },
      })),
    }
    const trimmed = trimClip(
      trimClip(reversed, 'c', 'start', inUs - original.inUs),
      'c',
      'end',
      outUs - original.outUs
    )
    const updated = handleCoreOp(
      trimmed,
      { op: 'update_clip', clipId: 'c', inUs: nextIn, outUs: nextOut },
      media,
      newId
    )
    expect(updated.clips[0]).toMatchObject({ inUs: nextIn, outUs: nextOut })
  }
)
test('duplicate_clip creates a second clip', () => {
  const withClip = addImported(project, [asset], () => 'c')
  expect(
    handleCoreOp(
      withClip,
      { op: 'duplicate_clip', clipId: 'c', newClipId: 'copy' },
      media,
      newId
    ).clips.map((clip) => clip.id)
  ).toEqual(['c', 'copy'])
})
test('delete_item removes a clip', () => {
  const withClip = addImported(project, [asset], () => 'c')
  expect(
    handleCoreOp(
      withClip,
      { op: 'delete_item', kind: 'clip', id: 'c' },
      media,
      newId
    ).clips
  ).toHaveLength(0)
})
