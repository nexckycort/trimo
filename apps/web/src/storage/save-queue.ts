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
    held: boolean
    due: boolean
  } = {
    pending: null,
    debounce: null,
    deadline: null,
    held: false,
    due: false,
  }
  let written = Promise.resolve()

  const clearTimers = () => {
    if (state.debounce !== null) timers.clear(state.debounce)
    if (state.deadline !== null) timers.clear(state.deadline)
    state.debounce = null
    state.deadline = null
  }

  const flush = () => {
    clearTimers()
    state.due = false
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

  const flushWhenFree = () => {
    if (state.held) {
      clearTimers()
      state.due = true
      return
    }
    void flush()
  }

  return {
    schedule: (value: T) => {
      state.pending = { value }
      if (state.debounce !== null) timers.clear(state.debounce)
      state.debounce = timers.set(flushWhenFree, policy.delayMs)
      state.deadline ??= timers.set(flushWhenFree, policy.maxWaitMs)
    },
    hold: (held: boolean) => {
      state.held = held
      if (!held && state.due) void flush()
    },
    flush,
  }
}
