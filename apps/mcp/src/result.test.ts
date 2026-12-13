import { expect, test } from 'bun:test'
import { toolImagesSuccess } from './result.ts'

test('moves image bytes to image blocks and keeps metadata structured', () => {
  const result = toolImagesSuccess({
    samples: [{ timeUs: 1_000_000 }],
    images: [
      {
        mime: 'image/jpeg',
        data: 'QUJD',
        width: 320,
        height: 180,
        timeUs: 0,
      },
    ],
  })
  expect(result.content[0]).toEqual({
    type: 'image',
    data: 'QUJD',
    mimeType: 'image/jpeg',
  })
  expect(result.structuredContent).toEqual({
    samples: [{ timeUs: 1_000_000 }],
    images: [{ mime: 'image/jpeg', width: 320, height: 180, timeUs: 0 }],
  })
  expect(
    JSON.stringify([result.structuredContent, result.content[1]])
  ).not.toContain('QUJD')
})

test('drops malformed image entries instead of advertising them', () => {
  const result = toolImagesSuccess({ images: [{ mime: 'image/jpeg' }] })
  expect(result.content).toHaveLength(1)
  expect(result.structuredContent).toEqual({ images: [] })
})

test('falls back to plain text success for non-object results', () => {
  const result = toolImagesSuccess('done')
  expect(result.content).toEqual([{ type: 'text', text: '"done"' }])
  expect(result.structuredContent).toBe('done')
})
