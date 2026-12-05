import { expect, test } from 'bun:test'
import type { Asset } from '@trimo/core'
import { previewSources } from './preview-sources'

const asset = (id: string): Asset => ({
  id,
  uri: `media/${id}.mp4`,
  kind: 'video',
  durationUs: 1_000_000,
  width: 1280,
  height: 720,
})

test('preview plays the proxy once it is ready, the original until then', () => {
  const original = new File(['o'], 'a.mp4')
  const proxy = new File(['p'], 'a-proxy.mp4')
  const other = new File(['b'], 'b.mp4')
  const assets = { a: asset('a'), b: asset('b'), c: asset('c') }
  expect(
    previewSources(assets, {
      originals: { a: original, b: other },
      proxies: { a: proxy },
    })
  ).toEqual({ 'media/a.mp4': proxy, 'media/b.mp4': other })
})
