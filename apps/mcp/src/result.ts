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

export const toolImageSuccess = (result: {
  mime: string
  data: string
  width: number
  height: number
  timeUs: number
}) => {
  const metadata = {
    mime: result.mime,
    width: result.width,
    height: result.height,
    timeUs: result.timeUs,
  }
  return {
    content: [
      {
        type: 'image' as const,
        data: result.data,
        mimeType: result.mime,
      },
      { type: 'text' as const, text: JSON.stringify(metadata) },
    ],
    structuredContent: metadata,
  }
}
