export type Timers = {
  set: (run: () => void, ms: number) => number
  clear: (id: number) => void
}

const browserTimers: Timers = {
  set: (run, ms) => window.setTimeout(run, ms),
  clear: (id) => window.clearTimeout(id),
}

export const createSaveQueue = <T>(
  write: (value: T) => Promise<unknown>,
  policy: { delayMs: number; maxWaitMs: number },
  timers = browserTimers
) => {
  const state: {
    pending: { value: T } | null
    debounce: number | null
    deadline: number | null
  } = { pending: null, debounce: null, deadline: null }
  let written = Promise.resolve()

  const clearTimers = () => {
    if (state.debounce !== null) timers.clear(state.debounce)
    if (state.deadline !== null) timers.clear(state.deadline)
    state.debounce = null
    state.deadline = null
  }

  const flush = () => {
    clearTimers()
    written = written
      .then(() => {
        const pending = state.pending
        state.pending = null
        return pending ? write(pending.value) : undefined
      })
      .then(
        () => undefined,
        () => undefined
      )
    return written
  }

  return {
    schedule: (value: T) => {
      state.pending = { value }
      if (state.debounce !== null) timers.clear(state.debounce)
      state.debounce = timers.set(() => void flush(), policy.delayMs)
      state.deadline ??= timers.set(() => void flush(), policy.maxWaitMs)
    },
    flush,
  }
}
