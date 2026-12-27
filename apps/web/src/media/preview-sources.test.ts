import { expect, test } from 'bun:test'
import type { Asset } from '@trimo/core'
import {
  mediaLoading,
  previewSources,
  timelineSources,
  withOriginal,
} from './preview-sources'

const asset = (id: string): Asset => ({
  id,
  uri: `media/${id}.mp4`,
  kind: 'video',
  durationUs: 1_000_000,
  width: 1280,
  height: 720,
})

const files = () => ({
  original: new File(['o'], 'a.mp4'),
  proxy: new File(['p'], 'a-proxy.mp4'),
  other: new File(['b'], 'b.mp4'),
})

test('a recovered original reappears on the timeline without clearing other missing files', () => {
  const original = files().original
  const media = withOriginal(
    { originals: {}, proxies: {}, missing: { a: true, b: true } },
    'a',
    original
  )
  expect(media.missing).toEqual({ b: true })
  expect(timelineSources({ a: asset('a') }, media).a?.visual).toBe(original)
})

test('preview video plays the proxy once it is ready and audio always plays the original', () => {
  const file = files()
  const sources = previewSources(
    { a: asset('a'), b: asset('b') },
    {
      originals: { a: file.original, b: file.other },
      proxies: { a: file.proxy },
      missing: {},
    }
  )
  expect(sources['media/a.mp4']).toEqual({
    original: file.original,
    proxy: file.proxy,
  })
  expect(sources['media/b.mp4']).toEqual({ original: file.other })
})

test('the preview waits for media still loading, and plays a missing file as empty', () => {
  const file = files()
  const assets = { a: asset('a'), c: asset('c') }
  const loading = { originals: { a: file.original }, proxies: {}, missing: {} }
  expect(mediaLoading(assets, loading)).toBe(true)
  const missing = { ...loading, missing: { c: true as const } }
  expect(mediaLoading(assets, missing)).toBe(false)
  expect(previewSources(assets, missing)['media/c.mp4']).toMatchObject({
    original: { size: 0 },
  })
})

test('timeline thumbnails come from the proxy when there is one, waveforms from the original, and a missing file is left out', () => {
  const file = files()
  expect(
    timelineSources(
      { a: asset('a'), b: asset('b'), c: asset('c'), d: asset('d') },
      {
        originals: { a: file.original, b: file.other },
        proxies: { a: file.proxy },
        missing: { d: true },
      }
    )
  ).toEqual({
    a: { kind: 'video', visual: file.proxy, audio: file.original },
    b: { kind: 'video', visual: file.other, audio: file.other },
    c: null,
  })
})
