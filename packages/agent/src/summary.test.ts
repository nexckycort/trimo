import { expect, test } from 'bun:test'
import {
  addImported,
  addText,
  createProject,
  DECORATION_FONT,
  decorationGlyph,
} from '@trimo/core'
import { summarizeProject } from './summary.ts'

test('summarizes an empty project with its defaults', () => {
  const summary = summarizeProject(
    createProject({ id: 'p', name: 'Project', now: 0 })
  )
  expect(summary).toMatchObject({
    id: 'p',
    name: 'Project',
    durationUs: 0,
    clips: [],
    overlays: [],
    texts: [],
    audio: [],
    assets: [],
  })
})

test('names the decorations of a text block instead of their glyph', () => {
  const project = addText(
    addImported(
      createProject({ id: 'p', name: 'Project', now: 0 }),
      [
        {
          id: 'a',
          uri: 'media/a.mp4',
          kind: 'video',
          durationUs: 8_000_000,
          width: 1920,
          height: 1080,
        },
      ],
      () => 'clip'
    ),
    't',
    0,
    decorationGlyph('star')
  )
  const summary = summarizeProject({
    ...project,
    texts: project.texts.map((text) => ({
      ...text,
      font: DECORATION_FONT,
      block: 'b',
    })),
  })
  expect(summary.texts[0]).toMatchObject({
    text: '',
    decoration: 'star',
    block: 'b',
  })
})
