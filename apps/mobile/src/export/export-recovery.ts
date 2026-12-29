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
