import { Schema } from 'effect'
import {
  ArchiveManifest,
  type ArchiveEntry,
  type ProjectArchive,
  archiveExtension,
  isSafeArchiveId,
} from './project-archive.ts'
import { PROJECT_VERSION } from './project.ts'

export const TRANSFER_PROTOCOL = 1
export const TRANSFER_ATTEMPTS = 5
export const TRANSFER_PAIR_PATH = '/v1/pair'
export const transferRpcPath = (name: TransferRpc) =>
  `/v1/rpc/${encodeURIComponent(name)}`
export const transferFilePath = (key: string) =>
  `/v1/files/${key.split('/').map(encodeURIComponent).join('/')}`
export const transferFileKey = (pathname: string) => {
  if (!pathname.startsWith('/v1/files/')) return null
  const segments = pathname.slice('/v1/files/'.length).split('/')
  if (segments.some((segment) => !segment)) return null
  const decoded = segments.map((segment) => {
    try {
      return decodeURIComponent(segment)
    } catch {
      return null
    }
  })
  return decoded.some((segment) => segment === null) ? null : decoded.join('/')
}
export const offerKey = (path: string) => `offer/${path}`
export const incomingKey = (id: string, path: string) =>
  `incoming/${id}/${path}`

export type TransferRpc =
  | 'info'
  | 'incoming'
  | 'commit'
  | 'status'
  | 'archive'
  | 'upload'
  | 'finish'
  | 'tags'

const NonNegativeInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const PositiveInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
const TransferKind = Schema.Literals([
  'project',
  'video',
  'audio',
  'image',
  'lut',
  'font',
])

const ContentTag = Schema.String.check(
  Schema.isPattern(/^[0-9]+-[0-9a-f]{16}$/)
)

export const TransferFile = Schema.Struct({
  path: Schema.String,
  bytes: NonNegativeInt,
  kind: TransferKind,
  codec: Schema.optional(Schema.String),
  width: Schema.optional(PositiveInt),
  height: Schema.optional(PositiveInt),
  tag: Schema.optional(ContentTag),
})
export type TransferFile = typeof TransferFile.Type

const TransferManifestBase = Schema.Struct({
  protocol: Schema.Literal(TRANSFER_PROTOCOL),
  name: Schema.String,
  projectVersion: PositiveInt,
  archive: ArchiveManifest,
  files: Schema.Array(TransferFile),
})
export const TransferManifest = TransferManifestBase.check(
  Schema.makeFilter(
    (manifest: typeof TransferManifestBase.Type) =>
      manifest.files.some(
        (file) => file.path === 'project.json' && file.kind === 'project'
      ) &&
      new Set(manifest.files.map((file) => file.path)).size ===
        manifest.files.length &&
      manifest.files.every((file) => isTransferPath(file.path))
  )
)
export type TransferManifest = typeof TransferManifest.Type

export const VideoDecoder = Schema.Struct({
  codec: Schema.String,
  maxWidth: PositiveInt,
  maxHeight: PositiveInt,
})
export type VideoDecoder = typeof VideoDecoder.Type
export const TransferInfo = Schema.Struct({
  protocol: Schema.Literal(TRANSFER_PROTOCOL),
  platform: Schema.Literals(['android', 'ios']),
  appVersion: Schema.String,
  projectVersion: PositiveInt,
  archiveFormatVersion: PositiveInt,
  decoders: Schema.Array(VideoDecoder),
  offer: Schema.NullOr(TransferManifest),
})
export type TransferInfo = typeof TransferInfo.Type

export const IncomingReply = Schema.Union([
  Schema.Struct({
    _tag: Schema.Literal('Accepted'),
    id: Schema.String,
    received: Schema.Record(Schema.String, NonNegativeInt),
  }),
  Schema.Struct({ _tag: Schema.Literal('NoSpace'), freeBytes: NonNegativeInt }),
  Schema.Struct({ _tag: Schema.Literal('FromNewerVersion') }),
  Schema.Struct({ _tag: Schema.Literal('Busy') }),
])
export type IncomingReply = typeof IncomingReply.Type
export const IncomingStatus = Schema.Union([
  Schema.Struct({
    _tag: Schema.Literal('Receiving'),
    received: Schema.Record(Schema.String, NonNegativeInt),
  }),
  Schema.Struct({ _tag: Schema.Literal('Importing') }),
  Schema.Struct({
    _tag: Schema.Literal('Done'),
    result: Schema.Literals([
      'Ok',
      'Corrupt',
      'FromNewerVersion',
      'NoSpace',
      'Failed',
    ]),
  }),
])
export type IncomingStatus = typeof IncomingStatus.Type
export const ArchiveReply = Schema.Union([
  Schema.Struct({
    _tag: Schema.Literal('Packing'),
    progress: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
  }),
  Schema.Struct({
    _tag: Schema.Literal('Ready'),
    key: Schema.String,
    bytes: NonNegativeInt,
  }),
  Schema.Struct({ _tag: Schema.Literal('Failed') }),
  Schema.Struct({ _tag: Schema.Literal('None') }),
])
export type ArchiveReply = typeof ArchiveReply.Type
export const UploadRequest = Schema.Struct({
  name: Schema.String,
  bytes: NonNegativeInt,
})
export type UploadRequest = typeof UploadRequest.Type
export const UploadReply = Schema.Union([
  Schema.Struct({
    _tag: Schema.Literal('Accepted'),
    id: Schema.String,
    key: Schema.String,
  }),
  Schema.Struct({ _tag: Schema.Literal('NoSpace'), freeBytes: NonNegativeInt }),
  Schema.Struct({ _tag: Schema.Literal('Busy') }),
])
export type UploadReply = typeof UploadReply.Type
export const PairRequest = Schema.Struct({
  secret: Schema.String.check(Schema.isPattern(/^[0-9A-HJKMNP-TV-Z]{6}$/)),
})
export type PairRequest = typeof PairRequest.Type
export const PairReply = Schema.Struct({
  token: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/)),
})
export type PairReply = typeof PairReply.Type
export const CommitRequest = Schema.Struct({ id: Schema.String })
export type CommitRequest = typeof CommitRequest.Type
const TagsRequest = Schema.Struct({ paths: Schema.Array(Schema.String) })
const TagsReply = Schema.Struct({
  tags: Schema.Record(Schema.String, ContentTag),
})

export const isTransferPath = (path: string) => {
  if (path === 'project.json') return true
  if (
    path.includes('..') ||
    path.includes('\\') ||
    path.split('/').length !== 2
  )
    return false
  const [directory, filename] = path.split('/')
  if (!filename) return false
  if (directory === 'media') {
    const extension = archiveExtension(filename)
    const id = extension ? filename.slice(0, -extension.length) : filename
    return isSafeArchiveId(id)
  }
  if (directory === 'fonts')
    return (
      /\.(ttf|otf)$/.test(filename) && isSafeArchiveId(filename.slice(0, -4))
    )
  if (directory === 'luts')
    return filename.endsWith('.cube') && isSafeArchiveId(filename.slice(0, -5))
  return false
}

export const toTransferManifest = (
  archive: ProjectArchive,
  input: {
    name: string
    describe: (entry: ArchiveEntry) => {
      bytes: number
      kind: TransferFile['kind']
      codec?: string
      width?: number
      height?: number
      tag?: string
    }
  }
): TransferManifest => ({
  protocol: TRANSFER_PROTOCOL,
  name: input.name,
  projectVersion: PROJECT_VERSION,
  archive: decodeArchiveManifest(archive.manifest),
  files: [
    {
      path: 'project.json',
      bytes: utf8Bytes(archive.project),
      kind: 'project',
    },
    ...archive.media.map((entry) => ({
      path: entry.path,
      ...input.describe(entry),
    })),
  ],
})

export const checkIncoming = (
  manifest: TransferManifest,
  info: Pick<
    TransferInfo,
    'projectVersion' | 'archiveFormatVersion' | 'decoders'
  >
) => {
  if (
    manifest.projectVersion > info.projectVersion ||
    manifest.archive.formatVersion > info.archiveFormatVersion
  )
    return { _tag: 'FromNewerVersion' } as const
  return {
    _tag: 'Ok',
    undecodable: manifest.files.filter(
      (file) =>
        file.kind === 'video' &&
        file.codec !== undefined &&
        !info.decoders.some(
          (decoder) =>
            decoder.codec === file.codec &&
            (file.width === undefined ||
              file.height === undefined ||
              (Math.max(file.width, file.height) <=
                Math.max(decoder.maxWidth, decoder.maxHeight) &&
                Math.min(file.width, file.height) <=
                  Math.min(decoder.maxWidth, decoder.maxHeight)))
        )
    ),
  } as const
}

type TransferFiles = Pick<TransferManifest, 'files'>
export const transferBytes = (manifest: TransferFiles) =>
  manifest.files.reduce((total, file) => total + file.bytes, 0)
export const unfinishedFiles = (
  manifest: TransferFiles,
  received: Record<string, number>
) => manifest.files.filter((file) => (received[file.path] ?? 0) < file.bytes)
export const remainingBytes = (
  manifest: TransferFiles,
  received: Record<string, number>
) =>
  manifest.files.reduce(
    (total, file) =>
      total + Math.max(0, file.bytes - (received[file.path] ?? 0)),
    0
  )

export const decodeTransferManifest =
  Schema.decodeUnknownOption(TransferManifest)
export const decodeTransferInfo = Schema.decodeUnknownOption(TransferInfo)
export const decodeIncomingReply = Schema.decodeUnknownOption(IncomingReply)
export const decodeIncomingStatus = Schema.decodeUnknownOption(IncomingStatus)
export const decodeArchiveReply = Schema.decodeUnknownOption(ArchiveReply)
export const decodeUploadRequest = Schema.decodeUnknownOption(UploadRequest)
export const decodeUploadReply = Schema.decodeUnknownOption(UploadReply)
export const decodePairRequest = Schema.decodeUnknownOption(PairRequest)
export const decodePairReply = Schema.decodeUnknownOption(PairReply)
export const decodeCommitRequest = Schema.decodeUnknownOption(CommitRequest)
export const decodeTagsRequest = Schema.decodeUnknownOption(TagsRequest)
export const decodeTagsReply = Schema.decodeUnknownOption(TagsReply)

const decodeArchiveManifest = Schema.decodeUnknownSync(
  Schema.fromJsonString(ArchiveManifest)
)

const utf8Bytes = (value: string) => {
  let bytes = 0
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index)
    const paired = unit >= 0xd800 && unit <= 0xdbff
    bytes += unit < 0x80 ? 1 : unit < 0x800 ? 2 : paired ? 4 : 3
    if (paired) index += 1
  }
  return bytes
}
