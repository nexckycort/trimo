export type History<T> = {
  past: readonly T[]
  present: T
  future: readonly T[]
}

export const HISTORY_LIMIT = 100

const snapshots = new WeakSet<object>()

const freezeSnapshot = <T>(value: T): T => {
  if (value === null || typeof value !== 'object' || snapshots.has(value))
    return value
  const prototype = Object.getPrototypeOf(value)
  if (
    prototype !== Object.prototype &&
    prototype !== Array.prototype &&
    prototype !== null
  )
    return value
  snapshots.add(value)
  Object.values(value).forEach(freezeSnapshot)
  return Object.freeze(value)
}

export const createHistory = <T>(present: T): History<T> => ({
  past: [],
  present: freezeSnapshot(present),
  future: [],
})

export const commit = <T>(history: History<T>, next: T): History<T> => {
  if (next === history.present) return history
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: freezeSnapshot(next),
    future: [],
  }
}

export const undo = <T>(history: History<T>): History<T> => {
  const previous = history.past.at(-1)
  if (previous === undefined) return history
  return {
    past: history.past.slice(0, -1),
    present: freezeSnapshot(previous),
    future: [history.present, ...history.future],
  }
}

export const redo = <T>(history: History<T>): History<T> => {
  const next = history.future[0]
  if (next === undefined) return history
  return {
    past: [...history.past, history.present],
    present: freezeSnapshot(next),
    future: history.future.slice(1),
  }
}
