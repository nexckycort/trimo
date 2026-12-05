export const READ = 0
export const WRITTEN = 1

export function createRing(capacity: number, start: number) {
  if (
    !Number.isInteger(capacity) ||
    capacity <= 0 ||
    capacity & (capacity - 1)
  ) {
    throw new RangeError('PCM ring capacity must be a power of two')
  }
  const header = 2 * Int32Array.BYTES_PER_ELEMENT
  const shared = new SharedArrayBuffer(
    header + 2 * capacity * Float32Array.BYTES_PER_ELEMENT
  )
  const state = new Int32Array(shared, 0, 2)
  state[READ] = state[WRITTEN] = start
  return {
    state,
    left: new Float32Array(shared, header, capacity),
    right: new Float32Array(
      shared,
      header + capacity * Float32Array.BYTES_PER_ELEMENT,
      capacity
    ),
    mask: capacity - 1,
  }
}

export type PcmRing = ReturnType<typeof createRing>

export function writeRing(
  ring: PcmRing,
  frame: number,
  left: Float32Array,
  right: Float32Array
) {
  const read = Atomics.load(ring.state, READ)
  const start = Math.max(read, frame)
  const end = Math.min(frame + left.length, read + ring.left.length)
  for (let i = start; i < end; i++) {
    ring.left[i & ring.mask] = left[i - frame] ?? 0
    ring.right[i & ring.mask] = right[i - frame] ?? 0
  }
  if (end > start) Atomics.store(ring.state, WRITTEN, end)
  return end
}
