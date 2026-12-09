import { stat } from 'node:fs/promises'
import { basename, extname, resolve } from 'node:path'
import { AgentError, EditOp, mediaKind } from '@trimo/agent'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import { uploadStream, type UploadTransfer } from '../bridge/upload.js'
import type { ToolDefinition } from './registry.js'

const mimeTypes: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
}

const ImportInput = Schema.Struct({
  paths: Schema.Array(Schema.String).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(50)
  ),
  placement: Schema.optionalKey(
    Schema.Literals(['timeline', 'overlay', 'audio'])
  ),
  atUs: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  wait: Schema.optionalKey(Schema.Literals(['none', 'media', 'proxies'])),
  returnState: Schema.optionalKey(Schema.Boolean),
})

export type ResolvedMediaPath = {
  input: string
  path: string
  name: string
  mime: string
  kind: 'video' | 'image' | 'audio'
  size: number
}

export type PreparedUploads = {
  paths: readonly ResolvedMediaPath[]
  transfers: readonly UploadTransfer[]
  descriptors: readonly {
    stream: number
    name: string
    mime: string
    size: number
  }[]
  refForPath: (path: string) => { upload: number }
}

export const cleanupFailedUpload = async <T>(
  call: Promise<T>,
  uploads: readonly { source: { destroy?: () => unknown } }[]
) => {
  try {
    return await call
  } catch (error) {
    uploads.forEach((upload) => upload.source.destroy?.())
    throw error
  }
}

let uploadStreamId = 0

export const nextUploadStream = () => {
  uploadStreamId = (uploadStreamId + 1) >>> 0
  return uploadStreamId
}

export const resolveMediaPath = async (
  input: string
): Promise<ResolvedMediaPath> => {
  const path = resolve(process.cwd(), input)
  let file
  try {
    file = await stat(path)
  } catch {
    throw new AgentError('file_not_found', `Media file was not found: ${input}`)
  }
  if (!file.isFile())
    throw new AgentError('file_not_found', `Media path is not a file: ${input}`)
  const extension = extname(path).slice(1).toLowerCase()
  const kind = mediaKind(extension)
  if (!kind)
    throw new AgentError(
      'unsupported_media',
      `Unsupported media type: ${extension || '(no extension)'}`,
      'Supported: mp4, m4v, mov, webm, mkv, jpg, jpeg, png, webp, gif, avif, bmp, mp3, m4a, aac, wav, ogg, opus, flac'
    )
  return {
    input,
    path,
    name: basename(path),
    mime: mimeTypes[extension] ?? 'application/octet-stream',
    kind,
    size: file.size,
  }
}

export const prepareUploads = async (
  inputs: readonly string[],
  nextStream: () => number
): Promise<PreparedUploads> => {
  const resolved = await Promise.all(inputs.map(resolveMediaPath))
  const unique = new Map(resolved.map((media) => [media.path, media]))
  const paths = [...unique.values()]
  const transfers = paths.map((media) => ({
    stream: nextStream(),
    name: media.name,
    mime: media.mime,
    size: media.size,
    source: uploadStream(media.path),
  }))
  return {
    paths,
    transfers,
    descriptors: transfers.map(({ stream, name, mime, size }) => ({
      stream,
      name,
      mime,
      size,
    })),
    refForPath: (input) => {
      const path = resolve(process.cwd(), input)
      const index = paths.findIndex((media) => media.path === path)
      if (index < 0)
        throw new AgentError('internal', 'An upload path was not prepared')
      return { upload: index }
    },
  }
}

export const prepareMediaRequest = async (
  input: unknown,
  nextStream: () => number
) => {
  const request = Schema.decodeUnknownSync(
    Schema.Record(Schema.String, Schema.Unknown)
  )(input)
  const ops = Schema.decodeUnknownSync(
    Schema.Array(Schema.Record(Schema.String, Schema.Unknown))
  )(request.ops)
  const paths = ops.flatMap((op) => {
    const media = op.media
    if (Array.isArray(media)) return media.flatMap((ref) => mediaPath(ref))
    return mediaPath(media)
  })
  const prepared = await prepareUploads(paths, nextStream)
  const normalized = ops.map((op) => {
    if (Array.isArray(op.media))
      return {
        ...op,
        media: op.media.map((ref) => resolveMediaRef(ref, prepared)),
      }
    if (op.media !== undefined)
      return { ...op, media: resolveMediaRef(op.media, prepared) }
    return op
  })
  const decoded = Schema.decodeUnknownResult(Schema.Array(EditOp))(normalized)
  if (decoded._tag === 'Failure') {
    prepared.transfers.forEach((upload) => upload.source.destroy?.())
    throw new AgentError(
      'bad_request',
      'Invalid edit operation',
      String(decoded.failure)
    )
  }
  const { uploads: _uploads, ...params } = request
  return {
    params: {
      ...params,
      ops: decoded.success,
      ...(prepared.descriptors.length > 0 && { uploads: prepared.descriptors }),
    },
    uploads: prepared.transfers,
  }
}

export const pairAssetPaths = <T extends { upload: number }>(
  assets: readonly T[],
  paths: readonly string[]
) =>
  assets.map((asset) => ({
    ...asset,
    path: paths[asset.upload],
  }))

export const importOps = (
  refs: readonly { upload: number }[],
  placement: 'timeline' | 'overlay' | 'audio',
  atUs?: number
) =>
  placement === 'timeline'
    ? [{ op: 'add_media', media: refs, ...(atUs !== undefined && { atUs }) }]
    : refs.map((media) => ({
        op: placement === 'overlay' ? 'add_overlay' : 'add_audio',
        media,
        startUs: atUs ?? 0,
      }))

const mediaPath = (value: unknown): string[] => {
  const ref = Schema.decodeUnknownResult(
    Schema.Record(Schema.String, Schema.Unknown)
  )(value)
  if (ref._tag !== 'Success') return []
  if (typeof ref.success.path === 'string') return [ref.success.path]
  if ('upload' in ref.success)
    throw new AgentError(
      'bad_request',
      'Upload indexes are reserved for the MCP bridge'
    )
  return []
}

const resolveMediaRef = (value: unknown, prepared: PreparedUploads) => {
  const ref = Schema.decodeUnknownResult(
    Schema.Record(Schema.String, Schema.Unknown)
  )(value)
  if (ref._tag !== 'Success') return value
  if (typeof ref.success.path === 'string')
    return prepared.refForPath(ref.success.path)
  return value
}

export const createMediaTools = (
  session: ReturnType<typeof createSession>
): ToolDefinition[] => {
  return [
    {
      name: 'import_media',
      title: 'Import media',
      description:
        'Import media files from this computer into the current project.',
      input: ImportInput,
      run: async (input, context) => {
        const options = Schema.decodeUnknownSync(ImportInput)(input)
        const placement = options.placement ?? 'timeline'
        const prepared = await prepareUploads(options.paths, nextUploadStream)
        if (
          placement === 'audio' &&
          prepared.paths.some((media) => media.kind !== 'audio')
        ) {
          prepared.transfers.forEach((upload) => upload.source.destroy?.())
          throw new AgentError(
            'unsupported_media',
            'Audio placement requires audio files'
          )
        }
        if (
          placement === 'overlay' &&
          prepared.paths.some((media) => media.kind === 'audio')
        ) {
          prepared.transfers.forEach((upload) => upload.source.destroy?.())
          throw new AgentError(
            'unsupported_media',
            'Overlay placement requires video or image files'
          )
        }
        const refs = options.paths.map((path) => prepared.refForPath(path))
        const result = await cleanupFailedUpload(
          session.call(
            'edit.apply',
            {
              ops: importOps(refs, placement, options.atUs),
              uploads: prepared.descriptors,
              wait: options.wait ?? 'media',
              returnState: options.returnState,
            },
            {
              ...context,
              uploads: prepared.transfers,
              idleMs: 60_000,
            }
          ),
          prepared.transfers
        )
        const output = Schema.decodeUnknownSync(
          Schema.Record(Schema.String, Schema.Unknown)
        )(result)
        const assets = Schema.decodeUnknownSync(
          Schema.Array(
            Schema.Struct({
              assetId: Schema.String,
              upload: Schema.Int,
              kind: Schema.String,
              durationUs: Schema.Number,
              width: Schema.Number,
              height: Schema.Number,
            })
          )
        )(output.assets)
        return {
          ...output,
          assets: pairAssetPaths(
            assets,
            prepared.paths.map((path) => path.input ?? path.path)
          ),
        }
      },
    },
  ]
}
