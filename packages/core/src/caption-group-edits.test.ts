import { describe, expect, test } from 'bun:test'
import {
  editLinkedTexts,
  linkedTextIds,
  setCaptionLinked,
  styleLinkedTexts,
} from './caption-group.ts'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { addKeyframe } from './keyframes.ts'
import type { Project, TextOverlay } from './project.ts'
import { applyTextBlock } from './text-block-template.ts'
import { designLayers, TEXT_DESIGNS } from './text-designs/index.ts'
import { textTemplateLayerOf } from './text-template-layers.ts'
import { applySavedTextTemplate } from './text-template-library.ts'
import { applyTextTemplate, textWithTemplate } from './text-templates.ts'
import {
  setTextAnimation,
  setTextLoop,
  styleText,
  type TextStyle,
  textWithAnimation,
  textWithLoop,
} from './text.ts'

const caption = (index: number): TextOverlay => ({
  ...textOverlay(`c${index}`, index * 1_000_000, (index + 1) * 1_000_000),
  text: `caption number ${index}`,
  color: index % 3 === 1 ? '#ff0000' : '#ffffff',
  group: 'captions',
  spans: [{ start: 0, end: 7, color: '#0000ff' }],
})

const mixed = (): Project =>
  addKeyframe(
    setCaptionLinked(
      {
        ...projectWith(videoAsset('a', 20_000_000)),
        texts: [
          textOverlay('title', 0, 2_000_000),
          ...Array.from({ length: 12 }, (_, index) => caption(index)),
          { ...caption(3), color: '#123456' },
          textOverlay('outro', 9_000_000, 12_000_000),
        ],
      },
      'c4',
      false
    ),
    { kind: 'text', id: 'c7' },
    7_500_000
  )

const oneByOne = (
  project: Project,
  textId: string,
  change: (project: Project, textId: string) => Project
) => linkedTextIds(project, textId).reduce(change, project)

const SELECTED = ['title', 'c0', 'c3', 'c4', 'c7', 'c11', 'missing']

const STYLES: TextStyle[] = [
  { color: '#ff0000' },
  { color: 'not a color' },
  { text: 'New words', font: 'serif', align: 'left' },
  { text: '  ', size: 9 },
  { box: { color: '#112233', radius: 4, lines: true }, stroke: null },
  { stroke: { color: '#000000', width: Number.NaN }, shadow: true },
]

describe('an edit of the linked captions', () => {
  test('styles them as editing one after another does', () => {
    SELECTED.forEach((textId) =>
      STYLES.forEach((style) => {
        const project = mixed()
        expect(styleLinkedTexts(project, textId, style)).toEqual(
          oneByOne(project, textId, (next, id) =>
            styleText(next, id, id === textId ? style : { ...style, text: '' })
          )
        )
      })
    )
  })

  test('animates them and applies templates as editing one after another does', () => {
    SELECTED.forEach((textId) => {
      const project = mixed()
      expect(
        editLinkedTexts(project, textId, (text) =>
          textWithAnimation(text, 'out', { kind: 'fade', durationUs: 1 })
        )
      ).toEqual(
        oneByOne(project, textId, (next, id) =>
          setTextAnimation(next, id, 'out', { kind: 'fade', durationUs: 1 })
        )
      )
      expect(
        editLinkedTexts(project, textId, (text) =>
          textWithLoop(text, { kind: 'pulse', speed: 99 })
        )
      ).toEqual(
        oneByOne(project, textId, (next, id) =>
          setTextLoop(next, id, { kind: 'pulse', speed: 99 })
        )
      )
      expect(
        editLinkedTexts(project, textId, (text) =>
          textWithTemplate(text, 'neon')
        )
      ).toEqual(
        oneByOne(project, textId, (next, id) =>
          applyTextTemplate(next, id, 'neon')
        )
      )
    })
  })

  test('changes each linked caption once and no other text', () => {
    const project = mixed()
    const seen: string[] = []
    const after = editLinkedTexts(project, 'c0', (text) => {
      seen.push(text.id)
      return { ...text, color: '#abcdef' }
    })
    expect(seen).toEqual(linkedTextIds(project, 'c0').filter(isFirst))
    project.texts.forEach((text, index) => {
      const kept = after.texts[index] === text
      expect(kept).toBe(after.texts[index]?.color !== '#abcdef')
    })
    expect(after.texts.filter((text) => text.color === '#abcdef')).toHaveLength(
      seen.length
    )
  })

  test('keeps the captions that already look that way', () => {
    const project = mixed()
    const after = styleLinkedTexts(project, 'c0', { color: '#ff0000' })
    expect(after.texts[1]).not.toBe(project.texts[1])
    expect(after.texts[2]).toBe(project.texts[2])
  })

  test('returns the same project when nothing changes', () => {
    const styled = styleLinkedTexts(mixed(), 'c0', { color: '#ff0000' })
    expect(styleLinkedTexts(styled, 'c5', { color: '#ff0000' })).toBe(styled)
    expect(editLinkedTexts(styled, 'c0', (text) => ({ ...text }))).toBe(styled)
    const templated = editLinkedTexts(styled, 'c0', (text) =>
      textWithTemplate(text, 'neon')
    )
    expect(
      editLinkedTexts(templated, 'c0', (text) => textWithTemplate(text, 'neon'))
    ).toBe(templated)
  })

  test('a saved template reaches every linked caption and no other text', () => {
    const project = mixed()
    const source = {
      ...textOverlay('source', 0, 1_000_000),
      color: '#fedcba',
      size: 0.09,
    }
    const after = applySavedTextTemplate(
      project,
      'c0',
      { layers: [textTemplateLayerOf(source, 0)] },
      { timeUs: 0 }
    )
    const linked = linkedTextIds(project, 'c0').filter(isFirst)
    expect(
      after.texts.flatMap((text) => (text.color === '#fedcba' ? text.id : []))
    ).toEqual(linked)
    project.texts.forEach((text, index) => {
      expect(after.texts[index]?.text).toBe(text.text)
      expect(after.texts[index] === text).toBe(!linked.includes(text.id))
    })
  })

  test('longer words in a text block still push the other words away', () => {
    const design = TEXT_DESIGNS.find(({ id }) => id === 'comicBurst')!
    const block = applyTextBlock(
      {
        ...projectWith(videoAsset('a', 10_000_000)),
        texts: [{ ...textOverlay('t', 0, 4_000_000), y: 0.5 }],
      },
      't',
      designLayers(design, ['wait', 'Wow', 'end']),
      { timeUs: 1_000_000 }
    )
    const id = block.texts.find((text) => text.text === 'Wow')!.id
    const style = { text: 'A phrase too long for a single line' }
    const after = styleLinkedTexts(block, id, style)
    expect(after).toEqual(styleText(block, id, style))
    const pushed = after.texts.filter(
      (text, index) => text.id !== id && text.y !== block.texts[index]?.y
    )
    expect(pushed).not.toHaveLength(0)
  })
})

const isFirst = (id: string, index: number, ids: readonly string[]) =>
  ids.indexOf(id) === index
