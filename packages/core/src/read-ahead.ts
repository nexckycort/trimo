const READS_AHEAD = 4

export const readAhead = <T>(readers: readonly (() => Promise<T>)[]) => {
  const started = new Map<number, Promise<T>>()
  const state = { next: 0 }
  return readers.map((_, index) => () => {
    readers.slice(state.next, index + READS_AHEAD).forEach((read) => {
      const reading = read()
      void reading.catch(() => undefined)
      started.set(state.next, reading)
      state.next += 1
    })
    const reading = started.get(index)!
    started.delete(index)
    return reading
  })
}
