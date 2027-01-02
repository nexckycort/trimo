const HOUR_MS = 60 * 60 * 1000

export const createUpdateRecheck = (
  check: () => Promise<unknown>,
  launchedAt: number
) => {
  let checkedAt = launchedAt
  return async (now: number) => {
    if (now - checkedAt < HOUR_MS) return
    const previous = checkedAt
    checkedAt = now
    await check().catch(() => {
      checkedAt = previous
    })
  }
}
