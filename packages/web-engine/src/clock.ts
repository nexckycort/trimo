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

const SNAP_US = 80_000
const GAIN = 0.05

export type Follower = {
  epoch: number
  startUs: number
  observedUs: number
  anchorUs: number
  anchorMs: number
  latencyUs: number
  positionUs: number
  locked: boolean
}

export const createFollower = (): Follower => ({
  epoch: -1,
  startUs: 0,
  observedUs: 0,
  anchorUs: 0,
  anchorMs: 0,
  latencyUs: 0,
  positionUs: 0,
  locked: false,
})

export const restartFollower = (
  follower: Follower,
  epoch: number,
  startUs: number,
  observedUs: number
) => {
  follower.epoch = epoch
  follower.startUs = startUs
  follower.observedUs = observedUs
  follower.positionUs = startUs
  follower.locked = false
}

export const followAudio = (
  follower: Follower,
  renderedUs: number,
  latencyUs: number,
  nowMs: number,
  draining = false
) => {
  if (!follower.locked) {
    if (renderedUs === follower.observedUs) return follower.startUs
    follower.locked = true
    follower.anchorUs = renderedUs
    follower.anchorMs = nowMs
    follower.latencyUs = latencyUs
  }
  const elapsedUs = (nowMs - follower.anchorMs) * 1000
  const latencyStep = elapsedUs / 8
  follower.latencyUs += Math.max(
    -latencyStep,
    Math.min(latencyStep, latencyUs - follower.latencyUs)
  )
  const predictedUs = follower.anchorUs + elapsedUs
  const errorUs = renderedUs - predictedUs
  const estimatedUs = draining
    ? predictedUs
    : Math.abs(errorUs) > SNAP_US
      ? renderedUs
      : predictedUs + errorUs * GAIN
  follower.anchorUs = Math.min(renderedUs + follower.latencyUs, estimatedUs)
  follower.anchorMs = nowMs
  follower.positionUs = Math.max(
    follower.positionUs,
    Math.round(follower.anchorUs - follower.latencyUs)
  )
  return follower.positionUs
}
