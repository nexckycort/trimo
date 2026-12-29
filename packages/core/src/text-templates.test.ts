import { describe, expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import {
  applyTextTemplate,
  TEXT_TEMPLATES,
  textTemplateOf,
} from './text-templates.ts'
import { addText, styleText } from './text.ts'

const withTitle = () =>
  addText(projectWith(videoAsset('a', 10_000_000)), 'title', 0, 'Hello')

const title = (project: ReturnType<typeof withTitle>) => {
  const text = project.texts.at(0)
  if (!text) throw new Error('The project has no text')
  return text
}

describe('applyTextTemplate', () => {
  test('applies the look and the animations of the template in one edit', () => {
    const before = title(withTitle())
    const text = title(applyTextTemplate(withTitle(), 'title', 'impact'))
    expect(text).toEqual({
      ...before,
      font: 'Anton-Regular',
      color: '#ffd60a',
      background: false,
      stroke: { color: '#000000', width: 0.16 },
      shadow: true,
      align: 'center',
      animIn: { kind: 'pop', durationUs: 350_000 },
      animOut: { kind: 'none', durationUs: 400_000 },
    })
  })

  test('keeps the content, the timing and the placement of the text', () => {
    const before = title(withTitle())
    const text = title(applyTextTemplate(withTitle(), 'title', 'diary'))
    expect(text.text).toBe(before.text)
    expect([text.startUs, text.endUs, text.x, text.y, text.size]).toEqual([
      before.startUs,
      before.endUs,
      before.x,
      before.y,
      before.size,
    ])
  })

  test('returns the same project when the template is already applied', () => {
    const project = applyTextTemplate(withTitle(), 'title', 'vlog')
    expect(applyTextTemplate(project, 'title', 'vlog')).toBe(project)
  })

  test('returns the same project for a missing text', () => {
    const project = withTitle()
    expect(applyTextTemplate(project, 'missing', 'neon')).toBe(project)
  })
})

describe('textTemplateOf', () => {
  test('recognizes every template after applying it', () => {
    expect(
      TEXT_TEMPLATES.map((template) =>
        textTemplateOf(
          title(applyTextTemplate(withTitle(), 'title', template.id))
        )
      )
    ).toEqual(TEXT_TEMPLATES.map((template) => template.id))
  })

  test('stops matching once the text is restyled', () => {
    const project = applyTextTemplate(withTitle(), 'title', 'retro')
    expect(
      textTemplateOf(title(styleText(project, 'title', { color: '#ffffff' })))
    ).toBeUndefined()
  })
})

test('message keeps the words and pops the whole bubble in together', () => {
  const project = applyTextTemplate(withTitle(), 'title', 'message')
  const text = title(project)
  expect(text.text).toBe('Hello')
  expect(text.box).toMatchObject({ tail: true, lines: false, radius: 1 })
  expect(text.animIn).toEqual({ kind: 'pop', durationUs: 350_000 })
  expect(textTemplateOf(text)).toBe('message')
  expect(applyTextTemplate(project, 'title', 'message')).toBe(project)
  expect(
    title(applyTextTemplate(project, 'title', 'caption')).box
  ).toBeUndefined()
})
