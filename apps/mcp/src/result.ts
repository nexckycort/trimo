import type { PreviewFrameResult } from '@trimo/agent'

export const toolError = (code: string, message: string, hint?: string) => ({
  isError: true as const,
  content: [
    {
      type: 'text' as const,
      text: JSON.stringify({ error: { code, message, ...(hint && { hint }) } }),
    },
  ],
})
export const toolSuccess = (result: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(result) }],
  structuredContent: result,
})

export const toolImageSuccess = (result: typeof PreviewFrameResult.Type) => {
  const { data, ...metadata } = result
  return {
    content: [
      {
        type: 'image' as const,
        data,
        mimeType: result.mime,
      },
      { type: 'text' as const, text: JSON.stringify(metadata) },
    ],
    structuredContent: metadata,
  }
}
