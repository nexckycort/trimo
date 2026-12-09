import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { once } from 'node:events'
import { ReadStream } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AgentError } from '@trimo/agent'
import { createSession } from '../bridge/session.js'
import { createEditTools } from './edit-tools.js'
import {
  importOps,
  cleanupFailedUpload,
  pairAssetPaths,
  prepareMediaRequest,
  prepareUploads,
  resolveMediaPath,
} from './media-tools.js'

const directories: string[] = []

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true }))
  )
})

const fixture = async (name = 'clip.mp4') => {
  const directory = await mkdtemp(join(tmpdir(), 'trimo-media-'))
  directories.push(directory)
  const path = join(directory, name)
  await writeFile(path, Buffer.from('media bytes'))
  return path
}

describe('media tool uploads', () => {
  it('resolves file metadata and rejects missing or unsupported paths', async () => {
    const path = await fixture('voice.M4A')
    await expect(resolveMediaPath(path)).resolves.toMatchObject({
      name: 'voice.M4A',
      mime: 'audio/mp4',
      kind: 'audio',
      size: 11,
    })
    await expect(
      resolveMediaPath(join(tmpdir(), 'missing.mp4'))
    ).rejects.toMatchObject({
      code: 'file_not_found',
    })
    const unsupported = await fixture('clip.txt')
    await expect(resolveMediaPath(unsupported)).rejects.toMatchObject({
      code: 'unsupported_media',
    })
  })

  it('deduplicates paths and turns path references into upload indexes', async () => {
    const path = await fixture()
    const prepared = await prepareUploads([path, path], () => 21)
    expect(prepared.paths).toHaveLength(1)
    expect(prepared.descriptors).toEqual([
      { stream: 21, name: 'clip.mp4', mime: 'video/mp4', size: 11 },
    ])
    expect(prepared.refForPath(path)).toEqual({ upload: 0 })
    prepared.transfers.forEach((upload) => upload.source.destroy?.())
  })

  it('rewrites edit media paths and validates the resulting wire ops', async () => {
    const path = await fixture()
    const prepared = await prepareMediaRequest(
      {
        ops: [
          { op: 'add_clip', media: { path }, id: 'clip-a' },
          { op: 'add_clip', media: { path }, id: 'clip-b' },
        ],
        ifRevision: 4,
      },
      () => 7
    )
    expect(prepared.params).toMatchObject({
      ifRevision: 4,
      ops: [
        { op: 'add_clip', media: { upload: 0 } },
        { op: 'add_clip', media: { upload: 0 } },
      ],
      uploads: [{ stream: 7, name: 'clip.mp4', mime: 'video/mp4', size: 11 }],
    })
    expect(prepared.uploads).toHaveLength(1)
    prepared.uploads.forEach((upload) => upload.source.destroy?.())
  })

  it('rejects a caller-supplied upload index', async () => {
    await expect(
      prepareMediaRequest(
        {
          ops: [{ op: 'add_clip', media: { upload: 0 } }],
        },
        () => 1
      )
    ).rejects.toBeInstanceOf(AgentError)
  })

  it('compiles each import placement', () => {
    const refs = [{ upload: 0 }, { upload: 1 }]
    const [first, second] = refs
    if (!first || !second) throw new Error('Expected two upload references')
    expect(importOps(refs, 'timeline', 4)).toEqual([
      { op: 'add_media', media: refs, atUs: 4 },
    ])
    expect(importOps(refs, 'overlay')).toEqual([
      { op: 'add_overlay', media: first, startUs: 0 },
      { op: 'add_overlay', media: second, startUs: 0 },
    ])
    expect(importOps(refs, 'audio', 12)).toEqual([
      { op: 'add_audio', media: first, startUs: 12 },
      { op: 'add_audio', media: second, startUs: 12 },
    ])
  })

  it('pairs imported assets with their original path indexes', () => {
    expect(
      pairAssetPaths(
        [
          { assetId: 'video', upload: 1 },
          { assetId: 'audio', upload: 0 },
          { assetId: 'second-video', upload: 2 },
        ],
        ['tone.wav', 'a.mp4', 'b.mp4']
      )
    ).toEqual([
      { assetId: 'video', upload: 1, path: 'a.mp4' },
      { assetId: 'audio', upload: 0, path: 'tone.wav' },
      { assetId: 'second-video', upload: 2, path: 'b.mp4' },
    ])
  })

  it('closes the add_clip read stream when no editor is connected', async () => {
    const path = await fixture()
    const session = createSession(async () => 'https://editor.example', 0)
    const call = spyOn(session, 'call')
    const tool = createEditTools(session).find(
      (entry) => entry.name === 'add_clip'
    )
    if (!tool) throw new Error('Missing add_clip tool')
    await expect(tool.run({ media: { path } }, {})).rejects.toMatchObject({
      code: 'not_connected',
    })

    const source = call.mock.calls[0]?.[2]?.uploads?.[0]?.source
    if (!(source instanceof ReadStream)) throw new Error('Missing read stream')
    const closed = source.closed ? Promise.resolve() : once(source, 'close')
    try {
      expect(source.destroyed).toBe(true)
    } finally {
      source.destroy()
      await closed
    }
  })

  it('destroys upload streams when the bridge call fails before sending', async () => {
    let destroyed = 0
    const upload = {
      source: {
        destroy: () => {
          destroyed += 1
        },
      },
    }
    await expect(
      cleanupFailedUpload(Promise.reject(new Error('No editor')), [upload])
    ).rejects.toThrow('No editor')
    expect(destroyed).toBe(1)
  })
})
