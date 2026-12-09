export const withHeartbeat = async <T>(
  task: Promise<T>,
  heartbeat: () => void,
  intervalMs = 10_000
) => {
  const timer = setInterval(heartbeat, intervalMs)
  try {
    return await task
  } finally {
    clearInterval(timer)
  }
}
