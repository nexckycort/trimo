import { offerKey, transferBytes, type TransferInfo } from '@trimo/core'
import {
  moveFile,
  readFile,
  removeDirectory,
  writeResumableStream,
} from '@/storage/opfs'
import { importProjectContents, type ImportResult } from '../import-project'
import { storedTag } from '../media-tag'
import type { Phone } from './phone-client'
import { canResumeAt, retrying, sequential, stagingName } from './transfer-plan'

export type ReceiveResult =
  | ImportResult
  | { _tag: 'NothingOffered' }
  | { _tag: 'Interrupted' }

export const receiveFromPhone = async (
  phone: Phone,
  info: TransferInfo,
  onProgress: (progress: { bytes: number; total: number }) => void,
  signal: AbortSignal
): Promise<ReceiveResult> => {
  const offer = info.offer
  if (!offer) return { _tag: 'NothingOffered' }
  const total = transferBytes(offer)
  const stage = stagingName(offer)
  const progress = {
    bytes: (
      await Promise.all(
        offer.files.map(async (file) =>
          canResumeAt(
            (await readFile(`${stage}/${file.path}`))?.size ?? 0,
            file.bytes
          )
        )
      )
    ).reduce((sum, size) => sum + size, 0),
  }
  const estimate = await navigator.storage.estimate()
  if (
    (estimate.quota ?? Infinity) - (estimate.usage ?? 0) <
    total - progress.bytes
  )
    return { _tag: 'NoSpace' }
  let scheduled = false
  const report = () => {
    if (scheduled) return
    scheduled = true
    requestAnimationFrame(() => {
      scheduled = false
      if (!signal.aborted) onProgress({ bytes: progress.bytes, total })
    })
  }
  const downloaded = await sequential(
    offer.files.map(
      (file) => () => downloadFile(phone, file, stage, signal, progress, report)
    )
  )
  if (!downloaded || signal.aborted) return { _tag: 'Interrupted' }
  const project = await readFile(`${stage}/project.json`)
  if (!project || project.size > 64 * 1024 * 1024) return { _tag: 'Corrupt' }
  const result = await importProjectContents({
    manifest: JSON.stringify(offer.archive),
    project: await project.text(),
    sizes: new Map(offer.files.map((file) => [file.path, file.bytes])),
    tags: {
      incoming: (path) => storedTag(`${stage}/${path}`),
      stored: storedTag,
    },
    signal,
    place: async (media) => {
      return moveFile(`${stage}/${media.path}`, media.uri).then(
        () => true,
        () => false
      )
    },
  })
  if (result._tag === 'Ok') await removeDirectory(stage)
  return result
}

const downloadFile = async (
  phone: Phone,
  file: NonNullable<TransferInfo['offer']>['files'][number],
  stage: string,
  signal: AbortSignal,
  progress: { bytes: number },
  report: () => void
) => {
  const path = `${stage}/${file.path}`
  const staged = await readFile(path)
  if (staged && staged.size === file.bytes) return true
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
  return result === true
}
