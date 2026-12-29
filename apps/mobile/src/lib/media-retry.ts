export const retryMedia = async <T>(
  operation: () => Promise<T>,
  transient: (message: string) => boolean
) => {
  try {
    return await operation()
  } catch (error) {
    if (!(error instanceof Error) || !transient(error.message)) throw error
    await new Promise((resolve) => setTimeout(resolve, 250))
    return operation()
  }
}

export const recordingNotReady = (message: string) =>
  message.includes('has no video track') ||
  message.includes('No video track in ')

export const proxyTargetLost = (message: string) =>
  message.includes('Cannot move the proxy for ')

export const frameProcessingFailed = (message: string) =>
  /Video frame processing error|ERROR_CODE_VIDEO_FRAME_PROCESSING_FAILED|glError:/.test(
    message
  )
