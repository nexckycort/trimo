import {
  ARCHIVE_PROJECT,
  decodeTagsReply,
  locateMedia,
  mapLimited,
  MEDIA_CHECKS_AT_ONCE,
  offerKey,
  sampleRanges,
  transferBytes,
  type TransferFile,
  type TransferInfo,
  type TransferManifest,
} from '@trimo/core'
import {
  moveFile,
  readFile,
  removeAllExcept,
  removeDirectory,
  removeFile,
  writeResumableStream,
} from '@/storage/opfs'
import { importProjectContents, type ImportResult } from '../import-project'
import { sampledTag, storedTag } from '../media-tag'
import type { Phone } from './phone-client'
import { STAGING_DIR, STAGING_LOCK } from './staging'
import {
  canResumeAt,
  partialName,
  retrying,
  sequential,
  stagedName,
} from './transfer-plan'

export type ReceiveResult =
  | ImportResult
  | { _tag: 'NothingOffered' }
  | { _tag: 'Interrupted' }

const TAGS_PER_REQUEST = 100

type Progress = { bytes: number; total: number }

const stagedPath = (file: Pick<TransferFile, 'path' | 'bytes'>) =>
  `${STAGING_DIR}/${stagedName(file)}`
const partialPath = (offer: TransferManifest, file: TransferFile) =>
  `${STAGING_DIR}/${partialName(offer, file)}`

export const receiveFromPhone = async (
  phone: Phone,
  info: TransferInfo,
  onProgress: (progress: Progress) => void,
  signal: AbortSignal
): Promise<ReceiveResult> => {
  const offer = info.offer
  if (!offer) return { _tag: 'NothingOffered' }
  return navigator.locks.request(STAGING_LOCK, { signal }, () =>
    receiveOffer(phone, offer, onProgress, signal)
  )
}

const receiveOffer = async (
  phone: Phone,
  offer: TransferManifest,
  onProgress: (progress: Progress) => void,
  signal: AbortSignal
): Promise<ReceiveResult> => {
  const projectFile = offer.files.find((file) => file.path === ARCHIVE_PROJECT)
  if (!projectFile) return { _tag: 'Corrupt' }
  await removeFile(stagedPath(projectFile))
  await removeFile(partialPath(offer, projectFile))
  const tags = phoneTags(
    phone,
    offer,
    await describedTags(phone, offer),
    signal
  )
  const wanted = await withoutStored(offer.files, tags)
  if (signal.aborted) return { _tag: 'Interrupted' }
  await removeAllExcept(
    STAGING_DIR,
    new Set(
      wanted.flatMap((file) => [stagedName(file), partialName(offer, file)])
    )
  )
  const checked = await mapLimited(wanted, MEDIA_CHECKS_AT_ONCE, (file) =>
    dropChanged(file, tags)
  )
  if (checked.includes(false)) return { _tag: 'Interrupted' }
  const staged = await Promise.all(
    wanted.map(async (file) => {
      const found =
        (await readFile(stagedPath(file))) ??
        (await readFile(partialPath(offer, file)))
      return canResumeAt(found?.size ?? 0, file.bytes)
    })
  )
  const progress = {
    bytes: staged.reduce((sum, size) => sum + size, 0),
    total: transferBytes({ files: wanted }),
  }
  const estimate = await navigator.storage.estimate()
  if (
    (estimate.quota ?? Infinity) - (estimate.usage ?? 0) <
    progress.total - progress.bytes
  )
    return { _tag: 'NoSpace' }
  let scheduled = false
  const report = () => {
    if (scheduled) return
    scheduled = true
    requestAnimationFrame(() => {
      scheduled = false
      if (!signal.aborted) onProgress({ ...progress })
    })
  }
  const download = (files: readonly TransferFile[]) =>
    sequential(
      files.map(
        (file) => () =>
          downloadFile(phone, offer, file, signal, progress, report)
      )
    )
  if (!(await download(wanted))) return { _tag: 'Interrupted' }
  const downloaded = new Set(wanted)
  const vanished = (await withoutStored(offer.files, tags)).filter(
    (file) => !downloaded.has(file)
  )
  progress.total += transferBytes({ files: vanished })
  if (!(await download(vanished)) || signal.aborted)
    return { _tag: 'Interrupted' }
  const project = await readFile(stagedPath(projectFile))
  if (!project || project.size > 64 * 1024 * 1024) return { _tag: 'Corrupt' }
  const sizes = new Map(offer.files.map((file) => [file.path, file.bytes]))
  const stagedMedia = (path: string) =>
    stagedPath({ path, bytes: sizes.get(path) ?? 0 })
  const [result] = await Promise.all([
    importProjectContents({
      manifest: JSON.stringify(offer.archive),
      project: await project.text(),
      sizes,
      tags: {
        incoming: async (path) =>
          (await storedTag(stagedMedia(path))) ?? tags(path),
        stored: storedTag,
      },
      signal,
      place: async (media) =>
        moveFile(stagedMedia(media.path), media.uri).then(
          () => true,
          () => false
        ),
    }),
    phone.rpc('finish', {}).catch(() => phone.info().catch(() => null)),
  ])
  if (result._tag === 'Ok') await removeDirectory(STAGING_DIR)
  return result
}

const describedTags = async (phone: Phone, offer: TransferManifest) => {
  const compared = (
    await mapLimited(offer.files, MEDIA_CHECKS_AT_ONCE, async (file) =>
      ((await readFile(file.path)) ?? (await readFile(stagedPath(file))))
        ? [file.path]
        : []
    )
  ).flat()
  const requests = Array.from(
    { length: Math.ceil(compared.length / TAGS_PER_REQUEST) },
    (_, index) =>
      compared.slice(index * TAGS_PER_REQUEST, (index + 1) * TAGS_PER_REQUEST)
  )
  const replies = await mapLimited(requests, 1, (paths) =>
    phone.rpc('tags', { paths }).then(decodeTagsReply, () => null)
  )
  return new Map(
    replies.flatMap((reply) =>
      reply?._tag === 'Some' ? Object.entries(reply.value.tags) : []
    )
  )
}

type PhoneTags = ReturnType<typeof phoneTags>

const phoneTags = (
  phone: Phone,
  offer: TransferManifest,
  known: Map<string, string>,
  signal: AbortSignal
) => {
  const sizes = new Map(offer.files.map((file) => [file.path, file.bytes]))
  return async (path: string) => {
    const bytes = sizes.get(path) ?? 0
    const tag =
      known.get(path) ??
      (await retrying(3, () => readTag(phone, path, bytes, signal), signal))
    if (tag) known.set(path, tag)
    return tag
  }
}

const readTag = async (
  phone: Phone,
  path: string,
  bytes: number,
  signal: AbortSignal
) => {
  const ranges = sampleRanges(bytes)
  const samples = await mapLimited(ranges, 1, async (range) => {
    const response = await phone.download(
      offerKey(path),
      range.start,
      signal,
      range.end
    )
    if (response.status === 206) return response.arrayBuffer()
    await response.body?.cancel()
    return new ArrayBuffer()
  })
  return ranges.every(
    (range, index) => samples[index]?.byteLength === range.end - range.start
  )
    ? sampledTag(bytes, samples)
    : null
}

const withoutStored = async (files: readonly TransferFile[], tags: PhoneTags) =>
  (
    await mapLimited(files, MEDIA_CHECKS_AT_ONCE, async (file) => {
      if (file.path === ARCHIVE_PROJECT) return [file]
      const found = await locateMedia(
        { path: file.path, uri: file.path },
        { incoming: tags, stored: storedTag }
      )
      return found && !found.missing ? [] : [file]
    })
  ).flat()

const dropChanged = async (file: TransferFile, tags: PhoneTags) => {
  const staged = await storedTag(stagedPath(file))
  if (!staged) return true
  const tag = await tags(file.path)
  if (!tag) return false
  if (tag !== staged) await removeFile(stagedPath(file))
  return true
}

const downloadFile = async (
  phone: Phone,
  offer: TransferManifest,
  file: TransferFile,
  signal: AbortSignal,
  progress: { bytes: number },
  report: () => void
) => {
  if ((await readFile(stagedPath(file)))?.size === file.bytes) return true
  const path = partialPath(offer, file)
  const staged = await readFile(path)
  if (staged?.size === file.bytes) {
    await moveFile(path, stagedPath(file))
    return true
  }
  let countedSize = canResumeAt(staged?.size ?? 0, file.bytes)
  const result = await retrying(
    3,
    async () => {
      const current = await readFile(path)
      const currentSize = canResumeAt(current?.size ?? 0, file.bytes)
      progress.bytes += currentSize - countedSize
      countedSize = currentSize
      const offset = currentSize
      const response = await phone.download(offerKey(file.path), offset, signal)
      if (!response.ok || !response.body) return null
      const writeOffset = response.status === 206 ? offset : 0
      if (offset > 0 && writeOffset === 0) {
        progress.bytes -= countedSize
        countedSize = 0
      }
      const body = response.body.pipeThrough(
        new TransformStream({
          transform(chunk, controller) {
            controller.enqueue(chunk)
            progress.bytes += chunk.byteLength
            countedSize += chunk.byteLength
            report()
          },
        })
      )
      const complete = await writeResumableStream(path, body, writeOffset)
      // oxlint-disable-next-line react-doctor/server-sequential-independent-await -- inspect the committed size after closing the staged writer.
      const saved = await readFile(path)
      return complete && saved?.size === file.bytes ? true : null
    },
    signal
  )
  if (result !== true) return false
  await moveFile(path, stagedPath(file))
  return true
}
