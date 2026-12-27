import { errorCode } from '@/lib/error-code'
export type CutoutProblem = 'tooLong' | 'noPerson' | 'unsupported' | 'failed'

export const cutoutProblemOf = (error: unknown): CutoutProblem | null => {
  const code = errorCode(error)
  if (code === 'ERR_CUTOUT_CANCELLED') return null
  if (code === 'ERR_CUTOUT_NO_PERSON') return 'noPerson'
  if (code === 'ERR_CUTOUT_UNSUPPORTED') return 'unsupported'
  return 'failed'
}
