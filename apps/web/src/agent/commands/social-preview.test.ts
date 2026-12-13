import { expect, test } from 'bun:test'
import { addImported, addText, createProject } from '@trimo/core'
import { socialPreview } from './social-preview'

test('flags visible titles overlapping the existing caption layout', () => {
  const empty = createProject({ id: 'prj', name: 'Example', now: 0 })
  const project = addImported(
    empty,
    [
      {
        id: 'video',
        kind: 'video',
        uri: 'media/video.mp4',
        width: 1080,
        height: 1920,
        durationUs: 4_000_000,
      },
    ],
    () => 'clip'
  )
  const withTitle = addText(project, 'title', 0, 'Title')
  const title = withTitle.texts[0]
  if (!title) throw new Error('Expected text')
  const canvas = { ...project.canvas, width: 1080, height: 1920 }
  const lower = { ...withTitle, canvas, texts: [{ ...title, y: 0.91 }] }
  expect(socialPreview(lower, 'reels', 500_000).warnings).toContainEqual({
    textId: 'title',
    area: 'caption',
  })
  expect(socialPreview(lower, 'reels', 3_999_999).warnings).toEqual([])
  expect(
    socialPreview(
      { ...lower, texts: [{ ...title, y: 0.35 }] },
      'reels',
      500_000
    ).warnings
  ).toEqual([])
})
