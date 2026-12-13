import { AgentError, EditOp, mediaRefs } from '@trimo/agent'
import type { Asset } from '@trimo/core'
import { Schema } from 'effect'
import { mediaPath, toAsset } from '@/media/imported-media'
import { probeMedia } from '@/media/probe'
import { removeFile, requestPersistence, readFile } from '@/storage/opfs'
import { createInboundStreams, type InboundUpload } from '../inbound-stream'

export const UploadDescriptor = Schema.Struct({
  stream: Schema.Int.check(
    Schema.isGreaterThanOrEqualTo(0),
    Schema.isLessThanOrEqualTo(0xffffffff)
  ),
  name: Schema.String.check(Schema.isMinLength(1)),
  mime: Schema.String.check(Schema.isMinLength(1)),
  size: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
})
const UploadParams = Schema.Struct({
  dryRun: Schema.optional(Schema.Boolean),
  uploads: Schema.optional(
    Schema.Array(UploadDescriptor).check(
      Schema.isMinLength(1),
      Schema.isMaxLength(50)
    )
  ),
})

const DRY_RUN_DIR = 'agent-dry-run'

export const sweepDryRunUploads = () =>
  navigator.storage
    .getDirectory()
    .then((root) => root.removeEntry(DRY_RUN_DIR, { recursive: true }))
    .catch(() => undefined)

export const inboundStreams = createInboundStreams(async (path) => {
  const [directoryName, fileName] = path.split('/')
  if (!directoryName || !fileName)
    throw new AgentError('bad_request', 'Invalid upload path')
  const directory = await (
    await navigator.storage.getDirectory()
  ).getDirectoryHandle(directoryName, { create: true })
  const handle = await directory.getFileHandle(fileName, { create: true })
  const writable = await handle.createWritable()
  return {
    write: async (chunk) => {
      const bytes = new Uint8Array(chunk.byteLength)
      bytes.set(chunk)
      await writable.write(bytes)
    },
    close: () => writable.close(),
    abort: async () => {
      await writable.abort()
    },
  }
}, removeFile)

export const importUploads = async (
  input: unknown,
  ops: readonly (typeof EditOp.Type)[],
  signal: AbortSignal
): Promise<Asset[]> => {
  const decoded = Schema.decodeUnknownResult(UploadParams)(input)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid media uploads',
      String(decoded.failure)
    )
  const uploads = decoded.success.uploads ?? []
  validateUploadReferences(ops, uploads.length)
  if (uploads.length === 0) return []
  if (!decoded.success.dryRun) void requestPersistence()
  const pending = uploads.map((upload) => {
    const assetId = crypto.randomUUID()
    const path = mediaPath(assetId, { name: upload.name, type: upload.mime })
    return {
      ...upload,
      assetId,
      path: decoded.success.dryRun
        ? path.replace('media/', `${DRY_RUN_DIR}/`)
        : path,
    }
  }) satisfies InboundUpload[]
  let stored
  try {
    stored = await inboundStreams.register(pending, signal)
    const assets = await Promise.all(
      stored.map(async (upload) => {
        const file = await readFile(upload.path)
        if (!file)
          throw new AgentError(
            'file_not_found',
            'An uploaded file was not saved'
          )
        const source = new File([file], upload.name, { type: upload.mime })
        const asset = toAsset(
          await probeMedia(source),
          upload.assetId,
          upload.path
        )
        if (!asset)
          throw new AgentError(
            'unsupported_media',
            `The uploaded file could not be decoded: ${upload.name}`
          )
        return asset
      })
    )
    return assets
  } catch (error) {
    pending.forEach((upload) =>
      inboundStreams.abort(upload.stream, 'Upload could not be imported')
    )
    await Promise.all(pending.map((upload) => removeFile(upload.path)))
    throw error
  }
}

export const receiveSource = async (
  descriptor: typeof UploadDescriptor.Type,
  signal: AbortSignal
) => {
  const id = crypto.randomUUID()
  const upload = {
    ...descriptor,
    assetId: id,
    path: mediaPath(id, { name: descriptor.name, type: descriptor.mime }),
  }
  try {
    await inboundStreams.register([upload], signal)
    const file = await readFile(upload.path)
    if (!file)
      throw new AgentError('file_not_found', 'An uploaded file was not saved')
    return { id, file, remove: () => removeFile(upload.path) }
  } catch (error) {
    inboundStreams.abort(upload.stream, 'Upload could not be imported')
    await removeFile(upload.path)
    throw error
  }
}

export const validateUploadReferences = (
  ops: readonly (typeof EditOp.Type)[],
  uploadCount: number
) => {
  const refs = mediaRefs(ops)
  if (refs.some((ref) => 'path' in ref))
    throw new AgentError(
      'bad_request',
      'Local paths must be resolved by the MCP server before reaching the editor'
    )
  const invalidIndex = refs.find(
    (ref) => 'upload' in ref && ref.upload >= uploadCount
  )
  if (invalidIndex && 'upload' in invalidIndex)
    throw new AgentError('bad_request', 'A media upload reference is invalid')
}
