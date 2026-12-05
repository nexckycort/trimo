export const createLatestWriter = <T>(
  write: (value: T) => Promise<unknown>,
  defer: (run: () => void) => void
) => {
  const state: { pending: { value: T } | null; deferred: boolean } = {
    pending: null,
    deferred: false,
  }
  let written = Promise.resolve()

  const flush = () => {
    state.deferred = false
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
      if (state.deferred) return
      state.deferred = true
      defer(flush)
    },
    flush,
  }
}
