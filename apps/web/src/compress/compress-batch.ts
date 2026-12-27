export type BatchItem<Result> =
  | { tag: 'waiting' }
  | { tag: 'running'; fraction: number }
  | { tag: 'done'; result: Result; beforeBytes: number; afterBytes: number }
  | { tag: 'cancelled' }
  | { tag: 'failed' }

export const isSettled = (item: BatchItem<unknown>) =>
  item.tag === 'done' || item.tag === 'cancelled' || item.tag === 'failed'

export const batchFraction = (items: readonly BatchItem<unknown>[]) =>
  items.length === 0
    ? 0
    : items.reduce(
        (sum, item) =>
          sum +
          (isSettled(item) ? 1 : item.tag === 'running' ? item.fraction : 0),
        0
      ) / items.length

export const batchPosition = (items: readonly BatchItem<unknown>[]) => {
  const active = items.findIndex((item) => item.tag === 'running')
  if (active >= 0) return active + 1
  const next = items.findIndex((item) => item.tag === 'waiting')
  return next < 0 ? items.length : next + 1
}

export const batchBytes = (items: readonly BatchItem<unknown>[]) =>
  items.reduce(
    (total, item) =>
      item.tag === 'done'
        ? {
            before: total.before + item.beforeBytes,
            after: total.after + item.afterBytes,
          }
        : total,
    { before: 0, after: 0 }
  )
