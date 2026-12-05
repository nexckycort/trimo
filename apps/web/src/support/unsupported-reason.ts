export type UnsupportedReason = 'browser' | 'isolation'

export const unsupportedReason = (scope: {
  crossOriginIsolated: boolean
  navigator: object
}): UnsupportedReason | undefined => {
  if (
    !('VideoDecoder' in scope) ||
    !('VideoEncoder' in scope) ||
    !('gpu' in scope.navigator)
  )
    return 'browser'
  if (!scope.crossOriginIsolated) return 'isolation'
  return undefined
}
