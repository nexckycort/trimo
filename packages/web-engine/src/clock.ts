export const createClock = () =>
  new BigInt64Array(new SharedArrayBuffer(BigInt64Array.BYTES_PER_ELEMENT))

export const writeClock = (clock: BigInt64Array, timeUs: number) => {
  if (Number.isSafeInteger(timeUs)) Atomics.store(clock, 0, BigInt(timeUs))
}

export const readClock = (clock: BigInt64Array) =>
  Number(Atomics.load(clock, 0))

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
