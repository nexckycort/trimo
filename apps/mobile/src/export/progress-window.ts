export const createProgressWindow = (report: (progress: number) => void) => {
  let offset = 0
  let span = 1
  let reached = 0
  return {
    use(nextOffset: number, nextSpan: number) {
      offset = nextOffset
      span = nextSpan
      reached = 0
      report(offset)
    },
    reached: () => reached,
    report(progress: number) {
      reached = progress
      report(offset + span * progress)
    },
  }
}

export const MEASURE_SHARE = { video: 0.1, audio: 0.5 } as const
