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
