export const createProgressWindow = (report: (progress: number) => void) => {
  let offset = 0
  let span = 1
  return {
    use(nextOffset: number, nextSpan: number) {
      offset = nextOffset
      span = nextSpan
      report(offset)
    },
    report(progress: number) {
      report(offset + span * progress)
    },
  }
}

export const MEASURE_SHARE = { video: 0.1, audio: 0.5 } as const
