import {
  checkIncoming,
  decodeIncomingStatus,
  incomingKey,
  remainingBytes,
  toProjectArchive,
  toTransferManifest,
  type IncomingStatus,
  type TransferInfo,
  type TransferManifest,
  type TransferFile,
} from '@trimo/core'
import { probeMedia } from '@/media/probe'
import { loadProject } from '@/projects/project-storage'
import { readFile } from '@/storage/opfs'
import { version } from '../../../package.json'
import type { Phone } from './phone-client'
import {
  mapIncomingReply,
  retrying,
  sequential,
  uploadChunkEnd,
} from './transfer-plan'

export type PreparedSend = {
  manifest: TransferManifest
  blobs: Map<string, Blob>
}
export type PrepareSendResult =
  | { _tag: 'Ok'; prepared: PreparedSend }
  | { _tag: 'Failed' }
export type SendToPhoneResult =
  | { _tag: 'Ok' }
  | { _tag: 'NoSpace'; freeBytes: number }
  | { _tag: 'FromNewerVersion' }
  | { _tag: 'Busy' }
  | { _tag: 'Interrupted' }
  | { _tag: 'Corrupt' }
  | { _tag: 'Failed' }

export const prepareSend = async (
  projectId: string
): Promise<PrepareSendResult> => {
  const loaded = await loadProject(projectId)
  if (loaded._tag !== 'Ok') return { _tag: 'Failed' }
  const archive = toProjectArchive(loaded.project, {
    appVersion: version,
    now: Date.now(),
  })
  const blobs = new Map<string, Blob>([
    ['project.json', new Blob([archive.project])],
  ])
  const media = await Promise.all(
    archive.media.map(async (entry) => ({
      ...entry,
      file: await readFile(entry.uri),
    }))
  )
  if (media.some((entry) => !entry.file)) return { _tag: 'Failed' }
  const mediaFiles = media.filter(
    (entry): entry is typeof entry & { file: File } => entry.file !== null
  )
  mediaFiles.forEach((entry) => blobs.set(entry.path, entry.file))
  const described = await Promise.all(
    mediaFiles.map(async (entry) => describeMedia(entry, loaded.project.assets))
  )
  if (described.some((file) => file === null)) return { _tag: 'Failed' }
  const descriptions = new Map(
    described.flatMap((file) => (file ? [[file.path, file] as const] : []))
  )
  const finalManifest = toTransferManifest(archive, {
    name: loaded.project.name,
    describe: (entry) => {
      const description = descriptions.get(entry.path)
      if (!description) throw new Error('missing transfer description')
      return description
    },
  })
  return { _tag: 'Ok', prepared: { manifest: finalManifest, blobs } }
}

export const checkSend = (manifest: TransferManifest, info: TransferInfo) =>
  checkIncoming(manifest, info)

export const sendToPhone = async (
  phone: Phone,
  prepared: PreparedSend,
  onProgress: (progress: { bytes: number; total: number }) => void,
  signal: AbortSignal
): Promise<SendToPhoneResult> => {
  const incoming = mapIncomingReply(
    await phone.rpc('incoming', prepared.manifest).catch(() => null)
  )
  if (incoming._tag === 'Interrupted') return incoming
  if (incoming._tag === 'NoSpace')
    return { _tag: 'NoSpace', freeBytes: incoming.freeBytes }
  if (incoming._tag === 'FromNewerVersion' || incoming._tag === 'Busy')
    return incoming
  const total = prepared.manifest.files.reduce(
    (sum, file) => sum + file.bytes,
    0
  )
  let received = incoming.received
  const progress = () =>
    onProgress({
      bytes: total - remainingBytes(prepared.manifest, received),
      total,
    })
  progress()
  const sent = await sequential(
    prepared.manifest.files.map(
      (file) => () =>
        uploadFile(
          phone,
          incoming.id,
          file,
          prepared,
          received,
          signal,
          (next) => {
            received = next
            progress()
          }
        ).then((next) => {
          if (!next) return false
          received = next
          progress()
          return true
        })
    )
  )
  if (!sent || signal.aborted) return { _tag: 'Interrupted' }
  const committed = await phone.rpc('commit', { id: incoming.id }).then(
    () => true,
    () => false
  )
  if (!committed) return { _tag: 'Interrupted' }
  return pollImport(phone, incoming.id, signal)
}

const uploadFile = (
  phone: Phone,
  id: string,
  file: TransferFile,
  prepared: PreparedSend,
  received: Record<string, number>,
  signal: AbortSignal,
  onProgress: (received: Record<string, number>) => void,
  recoveries = 0
): Promise<Record<string, number> | null> => {
  const blob = prepared.blobs.get(file.path)
  if (!blob || signal.aborted) return Promise.resolve(null)
  const offset = received[file.path] ?? 0
  if (offset >= blob.size) return Promise.resolve(received)
  const end = uploadChunkEnd(offset, blob.size)
  return phone
    .upload(incomingKey(id, file.path), blob.slice(offset, end), offset, signal)
    .then(
      (result) => (result.received > offset ? result.received : null),
      () => null
    )
    .then((nextOffset) => {
      if (nextOffset !== null && nextOffset <= blob.size) {
        const nextReceived = { ...received, [file.path]: nextOffset }
        onProgress(nextReceived)
        return uploadFile(
          phone,
          id,
          file,
          prepared,
          nextReceived,
          signal,
          onProgress
        )
      }
      if (recoveries >= 2) return null
      return readStatus(phone, id, signal).then((status) =>
        status?._tag === 'Receiving'
          ? uploadFile(
              phone,
              id,
              file,
              prepared,
              status.received,
              signal,
              onProgress,
              recoveries + 1
            )
          : null
      )
    })
}

const readStatus = (phone: Phone, id: string, signal: AbortSignal) =>
  retrying(
    3,
    () =>
      phone.rpc('status', { id }).then((reply) => {
        const decoded = decodeIncomingStatus(reply)
        return decoded._tag === 'Some' ? decoded.value : null
      }),
    signal
  )

const pollImport = (
  phone: Phone,
  id: string,
  signal: AbortSignal
): Promise<SendToPhoneResult> =>
  readStatus(phone, id, signal).then((status) => {
    if (!status || signal.aborted) return { _tag: 'Interrupted' }
    if (status._tag === 'Done') return mapDone(status.result)
    return new Promise((resolve) => setTimeout(resolve, 500)).then(() =>
      pollImport(phone, id, signal)
    )
  })

const mapDone = (
  result: Extract<IncomingStatus, { _tag: 'Done' }>['result']
): SendToPhoneResult => {
  if (result === 'Ok') return { _tag: 'Ok' }
  if (result === 'FromNewerVersion') return { _tag: result }
  if (result === 'NoSpace') return { _tag: result, freeBytes: 0 }
  if (result === 'Corrupt') return { _tag: result }
  return { _tag: 'Failed' }
}

const describeMedia = async (
  entry: { path: string; uri: string; file: File },
  assets: Record<string, { uri: string; kind: string }>
) => {
  if (entry.path.startsWith('luts/'))
    return { path: entry.path, bytes: entry.file.size, kind: 'lut' as const }
  if (entry.path.startsWith('fonts/'))
    return { path: entry.path, bytes: entry.file.size, kind: 'font' as const }
  const asset = Object.values(assets).find((item) => item.uri === entry.uri)
  if (!asset) return null
  if (asset.kind === 'image')
    return { path: entry.path, bytes: entry.file.size, kind: 'image' as const }
  if (asset.kind === 'audio')
    return { path: entry.path, bytes: entry.file.size, kind: 'audio' as const }
  const probe = await probeMedia(entry.file, { platformCodecsOnly: true })
  if (probe?.kind !== 'video') return null
  const codec = codecFamily(probe.codec)
  return {
    path: entry.path,
    bytes: entry.file.size,
    kind: 'video' as const,
    ...(codec && { codec }),
    width: probe.width,
    height: probe.height,
  }
}

const codecFamily = (codec: string | null) => {
  if (!codec) return undefined
  return /^(avc|hevc|vp9|av1|vp8)/i.exec(codec)?.[1]?.toLowerCase()
}
