import { describe, expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { createProject } from './project.ts'
import {
  addText,
  deleteText,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  MIN_TEXT_US,
  moveText,
  positionText,
  styleText,
  TEXT_DEFAULT_US,
  textTrimRangeUs,
  trimText,
} from './text.ts'

const withTitle = (atUs = 1_000_000) =>
  addText(projectWith(videoAsset('a', 10_000_000)), 'title', atUs, 'Hello')

const title = (project: ReturnType<typeof withTitle>) => {
  const text = project.texts.at(0)
  if (!text) throw new Error('The project has no text')
  return text
}

describe('addText', () => {
  test('places a white boxed caption near the bottom for the default duration', () => {
    expect(withTitle(1_000_000).texts).toEqual([
      {
        id: 'title',
        text: 'Hello',
        startUs: 1_000_000,
        endUs: 1_000_000 + TEXT_DEFAULT_US,
        x: 0.5,
        y: 0.8,
        size: 0.06,
        color: '#ffffff',
        background: true,
        keyframes: [],
      },
    ])
  })

  test('is cut at the end of the project', () => {
    const text = title(withTitle(8_000_000))

    expect([text.startUs, text.endUs]).toEqual([8_000_000, 10_000_000])
  })

  test('near the end it starts early enough to keep a minimum length', () => {
    const text = title(withTitle(12_000_000))

    expect([text.startUs, text.endUs]).toEqual([
      10_000_000 - MIN_TEXT_US,
      10_000_000,
    ])
  })

  test('never starts before the timeline', () => {
    expect(title(withTitle(-5_000_000)).startUs).toBe(0)
  })

  test('ignores an empty project and empty content', () => {
    const empty = createProject({ id: 'p', name: 'Empty', now: 0 })
    const project = projectWith(videoAsset('a', 10_000_000))

    expect(addText(empty, 'title', 0, 'Hello')).toBe(empty)
    expect(addText(project, 'title', 0, '  ')).toBe(project)
  })
})

describe('styleText', () => {
  test('applies only the fields in the patch', () => {
    const text = title(
      styleText(withTitle(), 'title', { color: '#ff0000', background: false })
    )

    expect([text.text, text.color, text.background, text.size]).toEqual([
      'Hello',
      '#ff0000',
      false,
      0.06,
    ])
  })

  test('changes the content', () => {
    expect(title(styleText(withTitle(), 'title', { text: 'Bye' })).text).toBe(
      'Bye'
    )
  })

  test('empty content keeps the previous text', () => {
    const project = withTitle()

    expect(styleText(project, 'title', { text: ' ' })).toBe(project)
  })

  test('the size is clamped to a readable range', () => {
    expect(title(styleText(withTitle(), 'title', { size: 1 })).size).toBe(
      MAX_TEXT_SIZE
    )
    expect(title(styleText(withTitle(), 'title', { size: 0 })).size).toBe(
      MIN_TEXT_SIZE
    )
  })

  test('an invalid color is ignored', () => {
    const project = withTitle()

    expect(styleText(project, 'title', { color: 'red' })).toBe(project)
  })

  test('returns the same project when nothing changes', () => {
    const project = withTitle()

    expect(styleText(project, 'title', { size: 0.06, text: 'Hello' })).toBe(
      project
    )
    expect(styleText(project, 'missing', { size: 0.1 })).toBe(project)
  })
})

describe('moveText', () => {
  test('moves the text and keeps its duration', () => {
    const text = title(moveText(withTitle(), 'title', 4_000_000))

    expect([text.startUs, text.endUs]).toEqual([
      4_000_000,
      4_000_000 + TEXT_DEFAULT_US,
    ])
  })

  test('never moves before the start of the timeline', () => {
    const text = title(moveText(withTitle(), 'title', -2_000_000))

    expect([text.startUs, text.endUs]).toEqual([0, TEXT_DEFAULT_US])
  })

  test('returns the same project when nothing moves', () => {
    const project = withTitle(1_000_000)

    expect(moveText(project, 'title', 1_000_000)).toBe(project)
    expect(moveText(project, 'missing', 0)).toBe(project)
  })
})

describe('trimText', () => {
  test('trimming the start keeps the end in place', () => {
    const text = title(trimText(withTitle(), 'title', 'start', 1_000_000))

    expect([text.startUs, text.endUs]).toEqual([2_000_000, 4_000_000])
  })

  test('trimming the end keeps the start in place', () => {
    const text = title(trimText(withTitle(), 'title', 'end', 2_000_000))

    expect([text.startUs, text.endUs]).toEqual([1_000_000, 6_000_000])
  })

  test('the start can not go before the timeline', () => {
    expect(
      title(trimText(withTitle(), 'title', 'start', -9_000_000)).startUs
    ).toBe(0)
  })

  test('a text keeps a minimum length', () => {
    const fromStart = title(trimText(withTitle(), 'title', 'start', 9_000_000))
    const fromEnd = title(trimText(withTitle(), 'title', 'end', -9_000_000))

    expect(fromStart.endUs - fromStart.startUs).toBe(MIN_TEXT_US)
    expect(fromEnd.endUs - fromEnd.startUs).toBe(MIN_TEXT_US)
  })

  test('the trim range reports the limits of each edge', () => {
    const text = title(withTitle(1_000_000))

    expect(textTrimRangeUs(text, 'start')).toEqual({
      minUs: -1_000_000,
      maxUs: TEXT_DEFAULT_US - MIN_TEXT_US,
    })
    expect(textTrimRangeUs(text, 'end')).toEqual({
      minUs: MIN_TEXT_US - TEXT_DEFAULT_US,
      maxUs: Infinity,
    })
  })

  test('returns the same project when the trim is clamped to nothing', () => {
    const project = withTitle(0)

    expect(trimText(project, 'title', 'start', -1_000_000)).toBe(project)
    expect(trimText(project, 'missing', 'end', 1_000_000)).toBe(project)
  })
})

describe('positionText', () => {
  test('moves the text center on the canvas', () => {
    const text = title(positionText(withTitle(), 'title', 0.25, 0.1))

    expect([text.x, text.y]).toEqual([0.25, 0.1])
  })

  test('keeps the center inside the canvas', () => {
    const text = title(positionText(withTitle(), 'title', -1, 2))

    expect([text.x, text.y]).toEqual([0, 1])
  })

  test('returns the same project when the position is unchanged', () => {
    const project = withTitle()

    expect(positionText(project, 'title', 0.5, 0.8)).toBe(project)
  })
})

describe('deleteText', () => {
  test('removes the text', () => {
    expect(deleteText(withTitle(), 'title').texts).toEqual([])
  })

  test('returns the same project for an unknown text', () => {
    const project = withTitle()

    expect(deleteText(project, 'missing')).toBe(project)
  })
})
