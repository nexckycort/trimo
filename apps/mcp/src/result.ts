import type { PreviewFrameResult } from '@trimo/agent'
import { Option, Schema } from 'effect'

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

const IterationImage = Schema.Struct({
  mime: Schema.String,
  data: Schema.String,
  width: Schema.Number,
  height: Schema.Number,
  timeUs: Schema.Number,
})
const decodeImage = Schema.decodeUnknownOption(IterationImage)
export function toolImagesSuccess(result: unknown) {
  if (typeof result !== 'object' || result === null) return toolSuccess(result)
  const entries = Object.entries(result).filter(([key]) => key !== 'images')
  const raw =
    'images' in result && Array.isArray(result.images) ? result.images : []
  const images = raw.flatMap((image) =>
    Option.match(decodeImage(image), {
      onNone: () => [],
      onSome: (decoded) => [decoded],
    })
  )
  const metadata = {
    ...Object.fromEntries(entries),
    images: images.map((image) => ({
      mime: image.mime,
      width: image.width,
      height: image.height,
      timeUs: image.timeUs,
    })),
  }
  return {
    content: [
      ...images.map((image) => ({
        type: 'image' as const,
        data: image.data,
        mimeType: image.mime,
      })),
      { type: 'text' as const, text: JSON.stringify(metadata) },
    ],
    structuredContent: metadata,
  }
}
