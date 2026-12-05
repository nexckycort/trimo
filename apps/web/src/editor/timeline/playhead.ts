const WORD_RANGE = 2 ** 32

export type PlayheadCell = Int32Array<SharedArrayBuffer>

export const createPlayheadCell = (): PlayheadCell =>
  new Int32Array(new SharedArrayBuffer(3 * Int32Array.BYTES_PER_ELEMENT))

export const writePlayheadUs = (cell: PlayheadCell, timeUs: number) => {
  const us = Math.max(0, Math.round(timeUs))
  Atomics.add(cell, 0, 1)
  Atomics.store(cell, 1, us % WORD_RANGE)
  Atomics.store(cell, 2, Math.floor(us / WORD_RANGE))
  Atomics.add(cell, 0, 1)
}

export const readPlayheadUs = (cell: PlayheadCell, previousUs: number) => {
  const before = Atomics.load(cell, 0)
  const low = Atomics.load(cell, 1) >>> 0
  const high = Atomics.load(cell, 2)
  return before % 2 === 0 && before === Atomics.load(cell, 0)
    ? high * WORD_RANGE + low
    : previousUs
}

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
