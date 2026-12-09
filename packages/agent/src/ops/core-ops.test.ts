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
