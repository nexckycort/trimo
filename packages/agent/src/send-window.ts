export const createSendWindow = (windowBytes: number) => {
  let sent = 0
  let acknowledged = 0
  let failure: Error | undefined
  const waiters: (() => void)[] = []
  const wake = () => waiters.splice(0).forEach((resolve) => resolve())
  const waitForSpace = async (bytes: number): Promise<void> => {
    if (failure) throw failure
    if (sent + bytes - acknowledged <= windowBytes) {
      sent += bytes
      return
    }
    await new Promise<void>((resolve) => waiters.push(resolve))
    return waitForSpace(bytes)
  }
  return {
    reserve: waitForSpace,
    ack(bytes: number) {
      acknowledged = Math.max(acknowledged, bytes)
      wake()
    },
    fail(error: Error) {
      failure = error
      wake()
    },
  }
}
