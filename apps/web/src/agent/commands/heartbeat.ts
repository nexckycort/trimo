export const withHeartbeat = async <T>(
  task: Promise<T>,
  heartbeat: () => void,
  intervalMs = 10_000,
  schedule = (callback: () => void, delay: number) => {
    const timer = globalThis.setInterval(callback, delay)
    return () => globalThis.clearInterval(timer)
  }
) => {
  const cancel = schedule(heartbeat, intervalMs)
  try {
    return await task
  } finally {
    cancel()
  }
}
