const CAPACITY = 4096
export const STATS_CHANNEL = 'trimo-timeline-stats'

export type FrameStats = {
  frames: number
  droppedFrames: number
  longestGapMs: number
  medianGapMs: number
  draws: number
  drawP99Ms: number
}

export const summarizeFrames = (
  times: readonly number[],
  drawsMs: readonly number[]
): FrameStats => {
  const gaps = times.slice(1).map((time, index) => time - times[index]!)
  const sortedGaps = [...gaps].sort((a, b) => a - b)
  const medianGapMs = sortedGaps[Math.floor(sortedGaps.length / 2)] ?? 0
  const sortedDraws = [...drawsMs].sort((a, b) => a - b)
  return {
    frames: times.length,
    droppedFrames: gaps.reduce(
      (dropped, gap) =>
        dropped + Math.max(0, Math.round(gap / medianGapMs) - 1),
      0
    ),
    longestGapMs: sortedGaps.at(-1) ?? 0,
    medianGapMs,
    draws: drawsMs.length,
    drawP99Ms: sortedDraws[Math.floor(sortedDraws.length * 0.99)] ?? 0,
  }
}

export const createFrameStats = () => {
  const times = new Float64Array(CAPACITY)
  const draws = new Float64Array(CAPACITY)
  const count = { times: 0, draws: 0, firstDrawAt: 0 }
  const read = () => {
    const start = Math.max(0, count.times - CAPACITY)
    const ordered = Array.from(
      { length: count.times - start },
      (_, i) => times[(start + i) % CAPACITY]!
    )
    return {
      ...summarizeFrames(ordered, [
        ...draws.subarray(0, Math.min(count.draws, CAPACITY)),
      ]),
      firstDrawAt: count.firstDrawAt,
    }
  }
  return {
    read,
    frame: (nowMs: number) => {
      times[count.times % CAPACITY] = nowMs
      count.times++
    },
    draw: (durationMs: number) => {
      count.firstDrawAt ||= performance.timeOrigin + performance.now()
      draws[count.draws % CAPACITY] = durationMs
      count.draws++
    },
    listen: () => {
      const channel = new BroadcastChannel(STATS_CHANNEL)
      channel.addEventListener(
        'message',
        (event: MessageEvent<'reset' | 'read'>) => {
          if (event.data === 'reset') {
            count.times = 0
            count.draws = 0
            return
          }
          // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a BroadcastChannel has no target origin
          channel.postMessage(read())
        }
      )
    },
  }
}
