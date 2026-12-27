import { describe, expect, test } from 'bun:test'
import { Option } from 'effect'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { toProjectArchive } from './project-archive.ts'
import {
  checkIncoming,
  decodeIncomingReply,
  decodeTagsReply,
  decodeTransferManifest,
  isTransferPath,
  remainingBytes,
  toTransferManifest,
  transferBytes,
  transferFileKey,
  transferFilePath,
  unfinishedFiles,
} from './project-transfer.ts'

const archive = toProjectArchive(projectWith(videoAsset('clip', 1_000_000)), {
  appVersion: '1.2.0',
  now: 1_700_000_000_000,
})
const manifest = toTransferManifest(archive, {
  name: 'Project',
  describe: (_entry) => ({
    bytes: 120,
    kind: 'video',
    codec: 'vp9',
    width: 1920,
    height: 1080,
  }),
})
const compatible = { projectVersion: 6, archiveFormatVersion: 1, decoders: [] }

describe('project transfer manifests', () => {
  test('builds a manifest from a project archive and counts UTF-8 bytes', () => {
    const result = toTransferManifest(
      { ...archive, project: 'é🙂' },
      {
        name: 'A project',
        describe: (_entry) => ({ bytes: 10, kind: 'video' }),
      }
    )
    expect(result.files[0]).toEqual({
      path: 'project.json',
      bytes: 6,
      kind: 'project',
    })
    expect(result.files[1]?.path).toBe('media/clip.mp4')
    expect(result.projectVersion).toBe(6)
    expect(result.archive.formatVersion).toBe(1)
  })

  test('accepts only flat safe archive paths', () => {
    expect(isTransferPath('project.json')).toBe(true)
    expect(isTransferPath('media/asset-1.mp4')).toBe(true)
    expect(isTransferPath('luts/teal.cube')).toBe(true)
    for (const path of [
      '../project.json',
      'media/../secret',
      'media/nested/a.mp4',
      'media/a\\b',
      'luts/x.txt',
    ])
      expect(isTransferPath(path)).toBe(false)
  })

  test('encodes every file key segment and reverses its route', () => {
    const path = transferFilePath('incoming/id one/media/a b.mp4')
    expect(path).toBe('/v1/files/incoming/id%20one/media/a%20b.mp4')
    expect(transferFileKey(path)).toBe('incoming/id one/media/a b.mp4')
    expect(transferFileKey('/other/path')).toBeNull()
    expect(transferFileKey('/v1/files/%xx')).toBeNull()
  })

  test('reports newer project and archive versions', () => {
    expect(
      checkIncoming({ ...manifest, projectVersion: 7 }, compatible)
    ).toEqual({ _tag: 'FromNewerVersion' })
    expect(
      checkIncoming(
        { ...manifest, archive: { ...manifest.archive, formatVersion: 2 } },
        compatible
      )
    ).toEqual({ _tag: 'FromNewerVersion' })
  })

  test('reports missing codecs and resolutions that exceed a decoder', () => {
    expect(
      checkIncoming(manifest, compatible)._tag === 'Ok' &&
        checkIncoming(manifest, compatible).undecodable
    ).toHaveLength(1)
    const hevc4k = {
      ...manifest,
      files: manifest.files.map((file) => ({
        ...file,
        codec: 'hevc',
        width: 3840,
        height: 2160,
      })),
    }
    const result = checkIncoming(hevc4k, {
      ...compatible,
      decoders: [{ codec: 'hevc', maxWidth: 1920, maxHeight: 1080 }],
    })
    expect(result._tag === 'Ok' && result.undecodable).toHaveLength(1)
  })

  test('matches portrait and landscape decoder limits by long and short sides', () => {
    const portrait = {
      ...manifest,
      files: manifest.files.map((file) => ({
        ...file,
        width: 1080,
        height: 1920,
      })),
    }
    expect(
      checkIncoming(portrait, {
        ...compatible,
        decoders: [{ codec: 'vp9', maxWidth: 1920, maxHeight: 1080 }],
      })
    ).toEqual({ _tag: 'Ok', undecodable: [] })
  })

  test('trusts a known codec whose size is unknown', () => {
    const unsized = {
      ...manifest,
      files: manifest.files.map((file) => ({
        path: file.path,
        bytes: file.bytes,
        kind: file.kind,
        ...(file.codec && { codec: 'avc' }),
      })),
    }
    expect(
      checkIncoming(unsized, {
        ...compatible,
        decoders: [{ codec: 'avc', maxWidth: 1920, maxHeight: 1080 }],
      })
    ).toEqual({ _tag: 'Ok', undecodable: [] })
  })

  test('sums transfer sizes and remaining bytes', () => {
    expect(transferBytes(manifest)).toBe(
      manifest.files.reduce((sum, file) => sum + file.bytes, 0)
    )
    expect(
      remainingBytes(manifest, {
        'project.json': manifest.files[0]?.bytes ?? 0,
      })
    ).toBe(120)
  })

  test('unfinished files leave out the ones the receiver has in full', () => {
    const [projectFile, media] = manifest.files
    if (!projectFile || !media) throw new Error('missing files')
    expect(unfinishedFiles(manifest, {})).toEqual([projectFile, media])
    expect(unfinishedFiles(manifest, { [media.path]: 119 })).toContain(media)
    expect(unfinishedFiles(manifest, { [media.path]: 120 })).toEqual([
      projectFile,
    ])
  })

  test('content tags are optional, checked, and unknown fields are ignored', () => {
    const decode = (extra: object) =>
      Option.getOrNull(
        decodeTransferManifest({
          ...manifest,
          files: manifest.files.map((file) => ({ ...file, ...extra })),
        })
      )
    expect(decode({})).toEqual(manifest)
    expect(decode({ futureField: 1 })).toEqual(manifest)
    expect(decode({ tag: '120-0123456789abcdef' })?.files[1]?.tag).toBe(
      '120-0123456789abcdef'
    )
    expect(decode({ tag: '../../120-0123456789abcdef' })).toBeNull()
  })

  test('a tags reply holds only content tags', () => {
    expect(
      Option.getOrNull(
        decodeTagsReply({ tags: { 'media/a.mp4': '120-0123456789abcdef' } })
      )
    ).toEqual({ tags: { 'media/a.mp4': '120-0123456789abcdef' } })
    expect(
      Option.isNone(decodeTagsReply({ tags: { 'media/a.mp4': '../a' } }))
    ).toBe(true)
  })

  test('rejects manifests without project files, with duplicate paths or invalid payloads', () => {
    expect(
      Option.isNone(
        decodeTransferManifest({ ...manifest, files: manifest.files.slice(1) })
      )
    ).toBe(true)
    expect(
      Option.isNone(
        decodeTransferManifest({
          ...manifest,
          files: [...manifest.files, ...manifest.files.slice(1, 2)],
        })
      )
    ).toBe(true)
    expect(
      Option.isNone(
        decodeTransferManifest({
          ...manifest,
          files: manifest.files.map((file) =>
            file.kind === 'video' ? { ...file, path: '../bad' } : file
          ),
        })
      )
    ).toBe(true)
    expect(
      Option.isNone(decodeIncomingReply({ _tag: 'NoSpace', freeBytes: -1 }))
    ).toBe(true)
  })
})
