export type MotionAnalyzer = (options: {
  assetId: string
  source: Blob
  signal?: AbortSignal
  onProgress?: (progress: number) => void
}) => Promise<void>

export const motionAnalyzer: MotionAnalyzer | null = null

export const motionEstimator = 'web1'
