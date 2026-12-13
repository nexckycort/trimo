import { expect, test } from 'bun:test'
import { mediaRefs } from './media-refs.ts'

test('collects media references across all importing operations', () => {
  expect(
    mediaRefs([
      { op: 'add_clip', media: { assetId: 'a' } },
      {
        op: 'replace_media',
        target: { kind: 'clip', id: 'c' },
        media: { sticker: 's' },
      },
      { op: 'add_audio', media: { upload: 2 }, startUs: 0 },
      { op: 'add_overlay', media: { path: '/tmp/v.mp4' }, startUs: 0 },
      { op: 'add_media', media: [{ assetId: 'b' }, { sticker: 't' }] },
      { op: 'delete_item', kind: 'clip', id: 'c' },
    ])
  ).toEqual([
    { assetId: 'a' },
    { sticker: 's' },
    { upload: 2 },
    { path: '/tmp/v.mp4' },
    { assetId: 'b' },
    { sticker: 't' },
  ])
})
