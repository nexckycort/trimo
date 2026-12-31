export const retryMedia = async <T>(
  operation: () => Promise<T>,
  transient: (message: string) => boolean,
  delays: readonly number[] = [250]
) => {
  const attempt = async (index: number): Promise<T> => {
    try {
      return await operation()
    } catch (error) {
      const delay = delays[index]
      if (
        delay === undefined ||
        !(error instanceof Error) ||
        !transient(error.message)
      )
        throw error
      await new Promise((resolve) => setTimeout(resolve, delay))
      return attempt(index + 1)
    }
  }
  return attempt(0)
}

export const recordingNotReady = (message: string) =>
  message.includes('has no video track') ||
  message.includes('No video track in ')

export const proxyTargetLost = (message: string) =>
  message.includes('Cannot move the proxy for ')

export const frameProcessingMayBenefitFromDownscaling = (message: string) =>
  !/GL_\w+.*extension is not supported/i.test(message) &&
  /Video frame processing error|ERROR_CODE_VIDEO_FRAME_PROCESSING_FAILED|glError:/.test(
    message
  )
