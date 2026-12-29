export type PlayheadCell = BigInt64Array<SharedArrayBuffer>

export const createPlayheadCell = (): PlayheadCell =>
  new BigInt64Array(new SharedArrayBuffer(BigInt64Array.BYTES_PER_ELEMENT))

export const writePlayheadUs = (cell: PlayheadCell, timeUs: number) => {
  const us = Math.max(0, Math.round(timeUs))
  if (Number.isSafeInteger(us)) Atomics.store(cell, 0, BigInt(us))
}

export const readPlayheadUs = (cell: PlayheadCell) =>
  Number(Atomics.load(cell, 0))

export const stepFrameUs = (timeUs: number, fps: number, frames: 1 | -1) => {
  const frameUs = 1_000_000 / fps
  const nearest = Math.round(timeUs / frameUs)
  const frame =
    Math.abs(nearest * frameUs - timeUs) < 1
      ? nearest
      : frames > 0
        ? Math.floor(timeUs / frameUs)
        : Math.ceil(timeUs / frameUs)
  return Math.round((frame + frames) * frameUs)
}
