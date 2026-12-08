import type { MotionAnalysisOptions } from '@trimo/web-engine'

export type MotionAnalyzer = (options: MotionAnalysisOptions) => Promise<void>

export const motionAnalyzer: MotionAnalyzer | null = async (options) => {
  const { analyzeMotion } = await import('@trimo/web-engine')
  return analyzeMotion(options)
}

export const motionEstimator = 'web3'
