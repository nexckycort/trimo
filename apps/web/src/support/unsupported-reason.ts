export type UnsupportedReason = 'browser' | 'isolation' | 'gpu'

export const unsupportedReason = (scope: {
  crossOriginIsolated: boolean
  navigator: object
}): UnsupportedReason | undefined => {
  if (
    !('AudioDecoder' in scope) ||
    !('AudioEncoder' in scope) ||
    !('VideoDecoder' in scope) ||
    !('VideoEncoder' in scope) ||
    !('gpu' in scope.navigator)
  )
    return 'browser'
  if (
    !scope.crossOriginIsolated ||
    !('SharedArrayBuffer' in scope) ||
    typeof scope.SharedArrayBuffer !== 'function'
  )
    return 'isolation'
  return undefined
}

// Brave and Chrome-without-acceleration ship navigator.gpu but give no adapter.
type GpuNavigator = { gpu?: { requestAdapter: () => Promise<unknown> } }

export const hasGpuAdapter = async (scope: {
  navigator: GpuNavigator
}): Promise<boolean> => {
  if (!scope.navigator.gpu) return false
  try {
    return (await scope.navigator.gpu.requestAdapter()) !== null
  } catch {
    return false
  }
}
