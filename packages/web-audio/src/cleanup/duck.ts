export type DuckPlan = {
  floor: number
  attack: number
  release: number
  starts: Float64Array
  ends: Float64Array
}

export const duckPlan = (
  duck: {
    amountDb: number
    attackUs: number
    releaseUs: number
    ranges: readonly { startUs: number; endUs: number }[]
  },
  rate: number
): DuckPlan => {
  const frames = (us: number) => Math.round((us / 1_000_000) * rate)
  return {
    floor: 10 ** (-duck.amountDb / 20),
    attack: Math.max(1, frames(duck.attackUs)),
    release: Math.max(1, frames(duck.releaseUs)),
    starts: Float64Array.from(duck.ranges, (range) => frames(range.startUs)),
    ends: Float64Array.from(duck.ranges, (range) => frames(range.endUs)),
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t)

export const duckGains = (
  plan: DuckPlan,
  first: number,
  last: number,
  out: Float32Array
) => {
  let next = 0
  let high = plan.starts.length
  while (next < high) {
    const middle = (next + high) >> 1
    if (plan.starts[middle]! <= first) next = middle + 1
    else high = middle
  }
  const depth = 1 - plan.floor
  for (let frame = first; frame < last; frame++) {
    while (next < plan.starts.length && plan.starts[next]! <= frame) next++
    let level = 0
    if (next > 0) {
      const since = frame - plan.ends[next - 1]!
      if (since < 0) level = 1
      else if (since < plan.release) level = smooth(1 - since / plan.release)
    }
    if (next < plan.starts.length) {
      const until = plan.starts[next]! - frame
      if (until < plan.attack)
        level = Math.max(level, smooth(1 - until / plan.attack))
    }
    out[frame - first] = 1 - depth * level
  }
}
