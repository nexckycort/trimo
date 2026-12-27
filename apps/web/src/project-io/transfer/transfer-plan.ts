import {
  decodeIncomingReply,
  type TransferFile,
  type TransferManifest,
} from '@trimo/core'

export const mapIncomingReply = (reply: unknown) => {
  const decoded = decodeIncomingReply(reply)
  if (decoded._tag === 'None') return { _tag: 'Interrupted' } as const
  return decoded.value
}

export const stagedName = (file: Pick<TransferFile, 'path' | 'bytes'>) =>
  `${file.bytes}-${file.path.replace('/', '-')}`

export const partialName = (
  offer: Pick<TransferManifest, 'archive'>,
  file: Pick<TransferFile, 'path' | 'bytes'>
) => `${offer.archive.createdAt}-${stagedName(file)}`

export const canResumeAt = (size: number, expected: number) =>
  size > expected ? 0 : size

export const UPLOAD_CHUNK_BYTES = 16 * 1024 * 1024

export const uploadChunkEnd = (offset: number, total: number) =>
  Math.min(offset + UPLOAD_CHUNK_BYTES, total)

export const groupTransferCode = (input: string) =>
  input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .slice(0, 16)
    .match(/.{1,4}/g)
    ?.join('-') ?? ''

export const sequential = (steps: readonly (() => Promise<boolean>)[]) =>
  steps.reduce(
    (previous, step) => previous.then((done) => (done ? step() : false)),
    Promise.resolve(true)
  )

export const retrying = <Value>(
  attempts: number,
  run: () => Promise<Value | null>,
  signal: AbortSignal
): Promise<Value | null> => {
  const attempt = (index: number): Promise<Value | null> => {
    if (signal.aborted) return Promise.resolve(null)
    const retry = () =>
      index + 1 < attempts
        ? new Promise((resolve) => setTimeout(resolve, 250 * 2 ** index)).then(
            () => attempt(index + 1)
          )
        : Promise.resolve(null)
    return run().then((value) => (value === null ? retry() : value), retry)
  }
  return attempt(0)
}
