import type { MotionAnalysisOptions } from '@trimo/web-engine'

export const motionAnalyzer = async (options: MotionAnalysisOptions) => {
  const { analyzeMotion } = await import('@trimo/web-engine')
  return analyzeMotion(options)
}

export const motionEstimator = 'web3'
