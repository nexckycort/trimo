import {
  ARCHIVE_FORMAT_VERSION,
  ARCHIVE_MIME_TYPE,
  PROJECT_VERSION,
  TRANSFER_PROTOCOL,
  archiveExtension,
  decodeCommitRequest,
  decodeTransferManifest,
  decodeUploadRequest,
  incomingKey,
  offerKey,
  remainingBytes,
  toTransferManifest,
  type ArchiveEntry,
  type ArchiveReply,
  type IncomingReply,
  type IncomingStatus,
  type Project,
  type ProjectArchive,
  type TransferInfo,
  type TransferManifest,
  type UploadReply,
  type VideoDecoder,
} from '@trimo/core'
import { Option, Schema } from 'effect'
import type { ImportResult } from '../import-project'

export type TransferOfferSource = {
  name: string
  project: Project
  archive: ProjectArchive
  bytes: number
}

export type TransferHostEvent =
  | { _tag: 'Contacted' }
  | { _tag: 'OfferReady'; manifest: TransferManifest }
  | {
      _tag: 'IncomingAccepted'
      id: string
      manifest: TransferManifest
      received: Record<string, number>
    }
  | {
      _tag: 'UploadAccepted'
      id: string
      name: string
      bytes: number
      received: number
    }
  | { _tag: 'Importing'; id: string }
  | { _tag: 'Done'; id: string; result: TransferResult; projectId?: string }
  | { _tag: 'ArchivePacking'; progress: number }

export type TransferHostDependencies = {
  info: () => Pick<TransferInfo, 'platform' | 'appVersion'>
  videoDecoders: () => Promise<VideoDecoder[]>
  freeBytes: () => number
  fileSize: (uri: string) => number
  deleteFile: (uri: string) => void
  writeText: (uri: string, text: string) => Promise<void>
  stagingUri: (id: string, path: string) => string
  removeStaging: (id: string) => Promise<void>
  serveFile: (
    key: string,
    uri: string,
    contentType: string,
    downloadName: string | null
  ) => void
  acceptFile: (key: string, uri: string, bytes: number) => void
  removeFiles: (prefix: string) => void
  prepareShare: (projectId: string) => Promise<TransferOfferSource | null>
  packArchive: (offer: TransferOfferSource) => Promise<string>
  importStaged: (
    id: string,
    manifest: TransferManifest
  ) => Promise<ImportResult>
  importArchive: (uri: string) => Promise<ImportResult>
  onEvent: (event: TransferHostEvent) => void
}

type IncomingSession = {
  id: string
  kind: 'incoming'
  status: 'receiving' | 'importing' | 'done'
  manifest: TransferManifest
  name: string
  bytes: number
  result?: TransferResult
  projectId?: string
}

type UploadSession = {
  id: string
  kind: 'upload'
  status: 'receiving' | 'importing' | 'done'
  uri: string
  key: string
  name: string
  bytes: number
  result?: TransferResult
  projectId?: string
}

type Session = IncomingSession | UploadSession
type TransferResult = Extract<IncomingStatus, { _tag: 'Done' }>['result']

type ArchiveJob =
  | { _tag: 'Packing' }
  | { _tag: 'Ready'; key: string; bytes: number }
  | { _tag: 'Failed' }

const EMPTY_REQUEST = Schema.decodeUnknownOption(Schema.Struct({}))
const SPACE_MARGIN = 50 * 1024 * 1024

export const transferId = (manifest: TransferManifest) =>
  `i-${hash(`${manifest.archive.createdAt}|${manifest.name}|${manifest.files.map((file) => `${file.path}:${file.bytes}`).join('|')}`, 2166136261)}-${hash(`${manifest.projectVersion}|${manifest.archive.formatVersion}|${manifest.name}`, 2246822519)}`

export const createTransferHost = (deps: TransferHostDependencies) => {
  const info = deps.info()
  const decoders = deps.videoDecoders()
  const sessions = new Map<string, Session>()
  let offer: {
    manifest: TransferManifest
    source: TransferOfferSource
  } | null = null
  let archiveJob: ArchiveJob | null = null
  let offerRevision = 0

  const handle = async (name: string, body: string) => {
    if (
      !['info', 'incoming', 'commit', 'status', 'archive', 'upload'].includes(
        name
      )
    )
      return jsonResponse(404, { error: 'not_found' })
    const parsed = parseJSON(body)
    if (!parsed.valid) return jsonResponse(400, { error: 'bad_request' })
    const request = parsed.value
    if (name === 'info') {
      if (Option.isNone(EMPTY_REQUEST(request)))
        return jsonResponse(400, { error: 'bad_request' })
      deps.onEvent({ _tag: 'Contacted' })
      return jsonResponse(200, {
        protocol: TRANSFER_PROTOCOL,
        platform: info.platform,
        appVersion: info.appVersion,
        projectVersion: PROJECT_VERSION,
        archiveFormatVersion: ARCHIVE_FORMAT_VERSION,
        decoders: await decoders,
        offer: offer?.manifest ?? null,
      } satisfies TransferInfo)
    }
    if (name === 'incoming') {
      const decoded = decodeTransferManifest(request)
      if (Option.isNone(decoded))
        return jsonResponse(400, { error: 'bad_request' })
      return jsonResponse(200, incoming(decoded.value))
    }
    if (name === 'upload') {
      const decoded = decodeUploadRequest(request)
      if (Option.isNone(decoded))
        return jsonResponse(400, { error: 'bad_request' })
      return jsonResponse(
        200,
        await upload(decoded.value.name, decoded.value.bytes)
      )
    }
    if (name === 'archive') {
      if (Option.isNone(EMPTY_REQUEST(request)))
        return jsonResponse(400, { error: 'bad_request' })
      return jsonResponse(200, await archive())
    }
    const decoded = decodeCommitRequest(request)
    if (Option.isNone(decoded))
      return jsonResponse(400, { error: 'bad_request' })
    if (name === 'status') return jsonResponse(200, status(decoded.value.id))
    return jsonResponse(200, await commit(decoded.value.id))
  }

  const prepareOffer = async (projectId: string) => {
    offerRevision += 1
    const revision = offerRevision
    offer = null
    archiveJob = null
    deps.removeFiles('offer/')
    deps.removeFiles('archive/')
    const prepared = await deps.prepareShare(projectId)
    if (!prepared) {
      return null
    }
    const kinds = new Map(
      Object.values(prepared.project.assets).map((asset) => [
        `media/${asset.id}${archiveExtension(asset.uri)}`,
        asset.kind,
      ])
    )
    const manifest = toTransferManifest(prepared.archive, {
      name: prepared.name,
      describe: (entry: ArchiveEntry) => ({
        bytes: deps.fileSize(entry.uri),
        kind: ownedKind(entry.path) ?? kinds.get(entry.path) ?? 'video',
      }),
    })
    if (revision !== offerRevision) return null
    const projectUri = deps.stagingUri(`offer-${projectId}`, 'project.json')
    await deps.writeText(projectUri, prepared.archive.project)
    deps.serveFile(
      offerKey('project.json'),
      projectUri,
      'application/json',
      null
    )
    prepared.archive.media.forEach((entry) =>
      deps.serveFile(
        offerKey(entry.path),
        entry.uri,
        'application/octet-stream',
        null
      )
    )
    offer = { manifest, source: prepared }
    archiveJob = null
    deps.onEvent({ _tag: 'OfferReady', manifest })
    return manifest
  }

  const incoming = (manifest: TransferManifest): IncomingReply => {
    if (
      manifest.projectVersion > PROJECT_VERSION ||
      manifest.archive.formatVersion > ARCHIVE_FORMAT_VERSION
    )
      return { _tag: 'FromNewerVersion' }
    const id = transferId(manifest)
    if (isImportingOther(id)) return { _tag: 'Busy' }
    const existing = sessions.get(id)
    if (existing?.status === 'importing' || existing?.status === 'done')
      return {
        _tag: 'Accepted',
        id,
        received: Object.fromEntries(
          manifest.files.map((file) => [file.path, file.bytes])
        ),
      }
    const received = incomingReceived(id, manifest)
    const freeBytes = deps.freeBytes()
    if (remainingBytes(manifest, received) + SPACE_MARGIN > freeBytes)
      return { _tag: 'NoSpace', freeBytes }
    manifest.files.forEach((file) =>
      deps.acceptFile(
        incomingKey(id, file.path),
        deps.stagingUri(id, file.path),
        file.bytes
      )
    )
    sessions.set(id, {
      id,
      kind: 'incoming',
      status: 'receiving',
      manifest,
      name: manifest.name,
      bytes: manifest.files.reduce((sum, file) => sum + file.bytes, 0),
    })
    deps.onEvent({ _tag: 'IncomingAccepted', id, manifest, received })
    return { _tag: 'Accepted', id, received }
  }

  const upload = async (name: string, bytes: number): Promise<UploadReply> => {
    const id = uploadId(name, bytes)
    if (isImportingOther(id)) return { _tag: 'Busy' }
    const existing = sessions.get(id)
    if (existing?.status === 'importing' || existing?.status === 'done')
      return {
        _tag: 'Accepted',
        id,
        key: existing.kind === 'upload' ? existing.key : `upload/${id}.trimo`,
      }
    const uri = deps.stagingUri(
      id,
      `${safeName(name).replace(/\.trimo$/i, '')}.trimo`
    )
    const received = stagedSize(uri, bytes)
    const freeBytes = deps.freeBytes()
    if (bytes - received + SPACE_MARGIN > freeBytes)
      return { _tag: 'NoSpace', freeBytes }
    const key = `upload/${id}.trimo`
    deps.acceptFile(key, uri, bytes)
    sessions.set(id, {
      id,
      kind: 'upload',
      status: 'receiving',
      uri,
      key,
      name,
      bytes,
    })
    deps.onEvent({ _tag: 'UploadAccepted', id, name, bytes, received })
    return { _tag: 'Accepted', id, key }
  }

  const status = (id: string): IncomingStatus => {
    const session = sessions.get(id)
    if (!session) return { _tag: 'Done', result: 'Failed' }
    if (session.status === 'importing') return { _tag: 'Importing' }
    if (session.status === 'done')
      return { _tag: 'Done', result: session.result ?? 'Failed' }
    return { _tag: 'Receiving', received: receivedForSession(session) }
  }

  const commit = async (id: string): Promise<IncomingStatus> => {
    const session = sessions.get(id)
    if (!session) return { _tag: 'Done', result: 'Failed' }
    if (session.status === 'importing') return { _tag: 'Importing' }
    if (session.status === 'done')
      return { _tag: 'Done', result: session.result ?? 'Failed' }
    const received = receivedForSession(session)
    if (
      Object.values(received).reduce((sum, bytes) => sum + bytes, 0) <
      session.bytes
    )
      return { _tag: 'Receiving', received }
    session.status = 'importing'
    deps.onEvent({ _tag: 'Importing', id })
    void finishImport(session)
    return { _tag: 'Importing' }
  }

  const archive = async (): Promise<ArchiveReply> => {
    if (!offer) return { _tag: 'None' }
    if (archiveJob?._tag === 'Ready') return archiveJob
    if (archiveJob?._tag === 'Failed') return archiveJob
    if (archiveJob?._tag === 'Packing') return { _tag: 'Packing', progress: 0 }
    const current = offer
    const revision = offerRevision
    archiveJob = { _tag: 'Packing' }
    deps.onEvent({ _tag: 'ArchivePacking', progress: 0 })
    void deps
      .packArchive(current.source)
      .then((uri) => {
        if (revision !== offerRevision) return
        const name = `${safeName(current.manifest.name)}.trimo`
        const key = `archive/${name}`
        const bytes = deps.fileSize(uri)
        deps.serveFile(key, uri, ARCHIVE_MIME_TYPE, name)
        archiveJob = { _tag: 'Ready', key, bytes }
      })
      .catch(() => {
        if (revision === offerRevision) archiveJob = { _tag: 'Failed' }
      })
    return { _tag: 'Packing', progress: 0 }
  }

  const finishImport = async (session: Session) => {
    const result = await (
      session.kind === 'incoming'
        ? deps.importStaged(session.id, session.manifest)
        : deps.importArchive(session.uri)
    ).catch(() => ({ _tag: 'Failed' as const }))
    session.status = 'done'
    session.result = importResult(result)
    if (result._tag === 'Ok') session.projectId = result.id
    deps.removeFiles(
      session.kind === 'incoming'
        ? `incoming/${session.id}/`
        : `upload/${session.id}.trimo`
    )
    await deps.removeStaging(session.id).catch(() => undefined)
    deps.onEvent({
      _tag: 'Done',
      id: session.id,
      result: session.result,
      ...(session.projectId && { projectId: session.projectId }),
    })
  }

  const incomingReceived = (id: string, manifest: TransferManifest) =>
    Object.fromEntries(
      manifest.files.map((file) => [
        file.path,
        stagedSize(deps.stagingUri(id, file.path), file.bytes),
      ])
    )

  const receivedForSession = (session: Session) => {
    if (session.kind === 'upload') {
      const size = stagedSize(session.uri, session.bytes)
      return { archive: size }
    }
    return incomingReceived(session.id, session.manifest)
  }

  const stagedSize = (uri: string, declared: number) => {
    const size = Math.max(0, deps.fileSize(uri))
    if (size <= declared) return size
    deps.deleteFile(uri)
    return 0
  }

  const isImportingOther = (id: string) =>
    [...sessions.values()].some(
      (session) => session.id !== id && session.status === 'importing'
    )

  return { handle, prepareOffer }
}

const ownedKind = (path: string) => {
  if (path.startsWith('luts/')) return 'lut'
  if (path.startsWith('fonts/')) return 'font'
  return null
}

const parseJSON = (
  body: string
): { valid: true; value: unknown } | { valid: false } => {
  try {
    const value: unknown = JSON.parse(body)
    return { valid: true, value }
  } catch {
    return { valid: false }
  }
}

const jsonResponse = (status: number, body: unknown) => ({
  status,
  body: JSON.stringify(body) ?? 'null',
})

const hash = (value: string, seed: number) => {
  let result = seed
  for (let index = 0; index < value.length; index += 1)
    result = Math.imul(result ^ value.charCodeAt(index), 16777619) >>> 0
  return result.toString(36)
}

const uploadId = (name: string, bytes: number) =>
  `u-${hash(`${name}|${bytes}`, 2166136261)}-${hash(`${bytes}|${name}`, 2246822519)}`

const safeName = (name: string) =>
  name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'project'

const importResult = (result: ImportResult): TransferResult => {
  if (result._tag === 'Ok') return 'Ok'
  if (result._tag === 'FromNewerVersion') return 'FromNewerVersion'
  if (result._tag === 'Corrupt' || result._tag === 'NotAProject')
    return 'Corrupt'
  if (result._tag === 'NoSpace') return 'NoSpace'
  return 'Failed'
}
