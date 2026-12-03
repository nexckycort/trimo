export type CutoutProblem = 'tooLong' | 'noPerson' | 'unsupported' | 'failed'

export const cutoutProblemOf = (error: unknown): CutoutProblem | null => {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? error.code
      : null
  if (code === 'ERR_CUTOUT_CANCELLED') return null
  if (code === 'ERR_CUTOUT_NO_PERSON') return 'noPerson'
  if (code === 'ERR_CUTOUT_UNSUPPORTED') return 'unsupported'
  return 'failed'
}
