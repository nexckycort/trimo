import { describe, expect, test } from 'bun:test'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import type { Project } from './project.ts'
import { placeTextBlockFrame, textBlockFrame } from './text-block-frame.ts'

const project: Project = {
  ...projectWith(videoAsset('a', 10_000_000)),
  texts: [
    { ...textOverlay('top', 0, 4_000_000), x: 0.4, y: 0.4, block: 'b' },
    {
      ...textOverlay('low', 0, 4_000_000),
      x: 0.6,
      y: 0.6,
      rotation: 12,
      block: 'b',
    },
    textOverlay('loose', 0, 1_000_000),
  ],
}

const frameOf = (value: Project, id = 'top') => {
  const frame = textBlockFrame(value, id, 0)
  if (!frame) throw new Error(`${id} has no block frame`)
  return frame
}

describe('textBlockFrame', () => {
  test('surrounds every text of the block', () => {
    const frame = frameOf(project)

    expect(frame.y - frame.height / 2).toBeLessThan(0.4)
    expect(frame.y + frame.height / 2).toBeGreaterThan(0.6)
    expect(frame.rotation).toBe(0)
    expect(frameOf(project, 'low').rotation).toBe(12)
  })

  test('grows with the lines a phrase wraps into', () => {
    const words = (text: string): Project => ({
      ...project,
      texts: project.texts.map((item) =>
        item.id === 'top' ? { ...item, text } : item
      ),
    })
    const long = 'one slow and very long morning at the beach'.repeat(3)
    const frame = frameOf(words(long))

    expect(frame.height).toBeGreaterThan(
      frameOf(words('one slow')).height + frame.size
    )
    expect(frame.y - frame.height / 2).toBeLessThan(0.4 - frame.size)
  })

  test('a text of its own has none', () => {
    expect(textBlockFrame(project, 'loose', 0)).toBeUndefined()
  })
})

describe('placeTextBlockFrame', () => {
  test('puts the frame where it is told, whichever text is selected', () => {
    const placement = { x: 0.45, y: 0.55, size: 0.045, rotation: 30 }

    ;['top', 'low'].forEach((id) => {
      const next = frameOf(placeTextBlockFrame(project, id, 0, placement), id)
      expect(next.x).toBeCloseTo(0.45)
      expect(next.y).toBeCloseTo(0.55)
      expect(next.size).toBeCloseTo(0.045)
      expect(next.rotation).toBeCloseTo(30)
      expect(next.height).toBeCloseTo(frameOf(project, id).height * 0.75)
    })
  })

  test('changes nothing when the frame stays', () => {
    expect(placeTextBlockFrame(project, 'top', 0, frameOf(project))).toEqual(
      project
    )
  })
})
