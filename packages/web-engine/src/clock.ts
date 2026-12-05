const WORD_RANGE = 2 ** 32

export const createClock = () =>
  new Int32Array(new SharedArrayBuffer(3 * Int32Array.BYTES_PER_ELEMENT))

export const writeClock = (clock: Int32Array, timeUs: number) => {
  Atomics.add(clock, 0, 1)
  Atomics.store(clock, 1, timeUs % WORD_RANGE)
  Atomics.store(clock, 2, Math.floor(timeUs / WORD_RANGE))
  Atomics.add(clock, 0, 1)
}

export const readClock = (clock: Int32Array, previousUs: number) => {
  const before = Atomics.load(clock, 0)
  const low = Atomics.load(clock, 1) >>> 0
  const high = Atomics.load(clock, 2)
  return before % 2 === 0 && before === Atomics.load(clock, 0)
    ? high * WORD_RANGE + low
    : previousUs
}
