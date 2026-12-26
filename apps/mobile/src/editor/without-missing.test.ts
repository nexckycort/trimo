import { describe, expect, test } from 'bun:test'
import {
  addAudioClip,
  addOverlay,
  type Asset,
  createProject,
  insertClips,
  setClipFilter,
  toEngineTimeline,
} from '@trimo/core'
import { unavailableAssets, withoutMissing } from './without-missing'

const asset = (id: string, kind: Asset['kind']): Asset => ({
  id,
  uri: `content://${id}`,
  kind,
  durationUs: 4_000_000,
  width: 1920,
  height: 1080,
})
const project = addAudioClip(
  addOverlay(
    addOverlay(
      setClipFilter(
        insertClips(
          createProject({ id: 'p', name: 'Test', now: 0 }),
          [
            { clipId: 'first', asset: asset('a', 'video') },
            { clipId: 'second', asset: asset('b', 'video') },
          ],
          0
        ),
        'second',
        'mono'
      ),
      asset('logo', 'image'),
      'o1',
      0
    ),
    asset('photo', 'image'),
    'o2',
    0
  ),
  asset('song', 'audio'),
  'm1',
  0
)
const timeline = toEngineTimeline(project)
const without = (...uris: string[]) =>
  withoutMissing(timeline, { uris, blankUri: 'file:///black.png' })

describe('withoutMissing', () => {
  test('keeps the timeline when nothing is missing', () => {
    expect(without()).toBe(timeline)
  })

  test('leaves out a missing overlay and a missing sound', () => {
    const shown = without('content://logo', 'content://song')
    expect(shown.overlays.map((overlay) => overlay.id)).toEqual(['o2'])
    expect(shown.audio).toEqual([])
    expect(shown.segments).toEqual(timeline.segments)
    expect(shown.durationUs).toBe(timeline.durationUs)
  })

  test('a missing clip is a black picture of the same length that covers the canvas', () => {
    const [first, second] = without('content://b').segments
    expect(first).toEqual(timeline.segments[0])
    expect(second).toMatchObject({
      clipId: 'second',
      uri: 'file:///black.png',
      kind: 'image',
      startUs: 4_000_000,
      inUs: 0,
      outUs: 4_000_000,
      volume: 0,
      filter: null,
    })
    expect(second?.transform.scale).toBeCloseTo(16 / 9)
  })

  test('a clip keeps playing from its proxy', () => {
    const proxied = toEngineTimeline(project, { b: 'file:///proxies/b.mp4' })
    expect(
      withoutMissing(proxied, {
        uris: ['content://b'],
        blankUri: 'file:///black.png',
      }).segments
    ).toEqual(proxied.segments)
  })
})

test('an asset is unavailable when its file is gone and it has no proxy', () => {
  const missing = ['content://a', 'content://b']
  expect(unavailableAssets(project.assets, [], {})).toEqual({})
  expect(
    unavailableAssets(project.assets, missing, { a: 'file:///proxies/a.mp4' })
  ).toEqual({ b: true })
})
