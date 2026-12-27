import { describe, expect, test } from 'bun:test'
import {
  contentTag,
  mapLimited,
  planArchiveMedia,
  SAMPLE_BYTES,
  sampleRanges,
} from './archive-media.ts'
import { projectWith, imageAsset, videoAsset } from './fixtures.test-support.ts'
import { addLut } from './look.ts'
import { fromProjectArchive, toProjectArchive } from './project-archive.ts'

const MEDIA = 'file:///documents/media/'
const LUTS = 'file:///documents/luts/'
const INFO = { appVersion: '1.2.0', now: 1 }
const project = addLut(
  projectWith(videoAsset('a', 2_000_000), imageAsset('b')),
  { id: 'teal', uri: `${LUTS}teal.cube`, name: 'Teal', size: 33 }
)

const plan = async (
  stored: Record<string, string>,
  incoming: (path: string) => string | null = () => '20-new'
) => {
  const archive = toProjectArchive(project, INFO)
  const imported = fromProjectArchive({
    manifest: archive.manifest,
    project: archive.project,
    files: archive.media.map((entry) => entry.path),
    mediaDirUri: MEDIA,
    lutDirUri: LUTS,
    fontDirUri: 'file:///documents/fonts/',
    isTaken: () => false,
    newId: () => 'fresh',
    now: 42,
  })
  if (imported._tag !== 'Ok') throw new Error(imported._tag)
  const asked: string[] = []
  const planned = await planArchiveMedia(imported, {
    incoming: async (path) => {
      asked.push(path)
      return incoming(path)
    },
    stored: async (uri) => stored[uri] ?? null,
  })
  return { ...planned, imported, asked }
}

describe('planArchiveMedia', () => {
  test('an empty library needs every file and compares none', async () => {
    const planned = await plan({})
    expect(planned.project).toBe(planned.imported.project)
    expect(planned.missing).toEqual(planned.imported.media)
    expect(planned.asked).toEqual([])
  })

  test('a stored file with the same content is reused', async () => {
    const planned = await plan({ [`${MEDIA}a.mp4`]: '20-new' })
    expect(planned.project).toBe(planned.imported.project)
    expect(planned.missing.map((entry) => entry.path)).toEqual([
      'media/b.jpg',
      'luts/teal.cube',
    ])
  })

  test.each(['7-old', '20-old'])(
    'a stored file with other content (%s) is kept and the import gets its own',
    async (other) => {
      const planned = await plan({
        [`${MEDIA}a.mp4`]: other,
        [`${LUTS}teal.cube`]: other,
      })
      expect(planned.project.assets.a?.uri).toBe(`${MEDIA}a-20-new.mp4`)
      expect(planned.project.assets.b).toEqual(
        planned.imported.project.assets.b
      )
      expect(planned.project.luts?.teal?.uri).toBe(`${LUTS}teal-20-new.cube`)
      expect(planned.missing).toEqual(planned.media)
      expect(planned.media).toContainEqual({
        path: 'media/a.mp4',
        uri: `${MEDIA}a-20-new.mp4`,
      })
    }
  )

  test('a file stored under its content name is reused', async () => {
    const planned = await plan({
      [`${MEDIA}a.mp4`]: '20-old',
      [`${MEDIA}a-20-new.mp4`]: '20-new',
    })
    expect(planned.project.assets.a?.uri).toBe(`${MEDIA}a-20-new.mp4`)
    expect(planned.missing.map((entry) => entry.path)).not.toContain(
      'media/a.mp4'
    )
    expect(toProjectArchive(planned.project, INFO).media[0]).toEqual({
      path: 'media/a.mp4',
      uri: `${MEDIA}a-20-new.mp4`,
    })
  })

  test('content that cannot be identified never replaces a stored file', async () => {
    await expect(
      plan({ [`${MEDIA}a.mp4`]: '20-old' }, () => null)
    ).rejects.toThrow('Cannot identify media/a.mp4')
  })
})

test('a content tag covers the size and samples of the start, middle and end', () => {
  const digest = Uint8Array.from({ length: 32 }, (_, index) => index).buffer
  expect(contentTag(20, digest)).toBe('20-0001020304050607')
  const whole = 3 * SAMPLE_BYTES
  expect(sampleRanges(10)).toEqual([{ start: 0, end: 10 }])
  expect(sampleRanges(whole)).toEqual([{ start: 0, end: whole }])
  expect(sampleRanges(whole + 101)).toEqual([
    { start: 0, end: SAMPLE_BYTES },
    { start: SAMPLE_BYTES + 50, end: 2 * SAMPLE_BYTES + 50 },
    { start: 2 * SAMPLE_BYTES + 101, end: whole + 101 },
  ])
})

test('limited work keeps its order and never exceeds the limit', async () => {
  const running = { now: 0, most: 0 }
  const results = await mapLimited([1, 2, 3, 4, 5, 6, 7], 3, async (item) => {
    running.now += 1
    running.most = Math.max(running.most, running.now)
    await Promise.resolve()
    running.now -= 1
    return item * 2
  })
  expect(results).toEqual([2, 4, 6, 8, 10, 12, 14])
  expect(running.most).toBe(3)
  await expect(
    mapLimited([1], 3, () => Promise.reject(new Error('failed')))
  ).rejects.toThrow('failed')
})
