import { rootCause } from '@/lib/error-causes'

export const exportIssue = (error: unknown) => {
  const code =
    typeof error === 'object' && error && 'code' in error ? error.code : null
  const cause = rootCause(error)
  if (code === 'ERR_EXPORT_CANCELLED' || cause === 'The export was cancelled')
    return 'cancelled'
  if (code === 'ERR_EXPORT_BUSY' || cause === 'An export is already running')
    return 'busy'
  if (
    code === 'ERR_EXPORT_PERMISSION' ||
    cause === 'Trimo needs permission to add videos to your photo library'
  )
    return 'permission'
  if (
    cause === 'Disk Full' ||
    cause === 'Disco lleno' ||
    cause?.includes('ENOSPC')
  )
    return 'space'
  return 'unknown'
}

export const whenEncoderFree = async <T>(
  signal: AbortSignal,
  run: () => Promise<T>
) => {
  const attempt = async (index: number): Promise<T> => {
    if (signal.aborted) throw new Error('Export cancelled')
    try {
      return await run()
    } catch (error) {
      const delay = [100, 300, 600][index]
      if (delay === undefined || exportIssue(error) !== 'busy') throw error
      await new Promise((resolve) => setTimeout(resolve, delay))
      return attempt(index + 1)
    }
  }
  return attempt(0)
}

type Activity = {
  currentState?: string | null
  addEventListener: (
    name: 'change',
    listener: (state: string) => void
  ) => { remove: () => void }
}

const waitForActive = (app: Activity, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted || app.currentState === 'active') return resolve()
    const finish = () => {
      listener.remove()
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const listener = app.addEventListener('change', (state) => {
      if (state === 'active') finish()
    })
    signal.addEventListener('abort', finish)
  })

const isSuspended = (state?: string | null) =>
  state === 'background' || state === 'inactive'

export const recoverInterruptedExport = async <T>(
  app: Activity,
  signal: AbortSignal,
  progress: { reached: () => number; report: (value: number) => void },
  run: () => Promise<T>
) => {
  let wasSuspended = isSuspended(app.currentState)
  const subscription = wasSuspended
    ? undefined
    : app.addEventListener('change', (state) => {
        if (isSuspended(state)) wasSuspended = true
      })
  try {
    return await whenEncoderFree(signal, run).finally(() =>
      subscription?.remove()
    )
  } catch (error) {
    const cause = rootCause(error)
    const reached = progress.reached()
    const unavailable =
      cause === 'Cannot Complete Action' ||
      (reached === 0 &&
        cause?.includes('TrimoEngine.TimelineCompositionError error 2.'))
    if (
      !unavailable &&
      cause !== 'Operation Interrupted' &&
      cause !== 'Operación interrumpida'
    )
      throw error
    const suspended = isSuspended(app.currentState)
    const beforeFirstFrame =
      reached === 0 && (wasSuspended || suspended || unavailable)
    const partial = reached > 0 && reached < 0.99
    if (signal.aborted || !(partial || beforeFirstFrame)) throw error
    if (unavailable) await new Promise((resolve) => setTimeout(resolve, 500))
    if (isSuspended(app.currentState)) await waitForActive(app, signal)
    if (signal.aborted) throw error
    progress.report(0)
    return whenEncoderFree(signal, run)
  }
}
