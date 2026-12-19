import { decodeIncomingReply, type TransferInfo } from '@trimo/core'

export const mapIncomingReply = (reply: unknown) => {
  const decoded = decodeIncomingReply(reply)
  if (decoded._tag === 'None') return { _tag: 'Interrupted' } as const
  if (decoded.value._tag === 'Accepted')
    return {
      _tag: 'Accepted',
      id: decoded.value.id,
      received: decoded.value.received,
    } as const
  return decoded.value
}

export const stagingName = (offer: NonNullable<TransferInfo['offer']>) => {
  const nameHash =
    Array.from(offer.name).reduce(
      (hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619),
      2166136261
    ) >>> 0
  return `transfers/${offer.archive.createdAt}-${nameHash.toString(36)}`
}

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
