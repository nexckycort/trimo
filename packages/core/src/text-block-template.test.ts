import { describe, expect, test } from 'bun:test'
import { placeLinkedTexts, resizeLinkedTexts } from './caption-group.ts'
import { decorationOf, isDecoration } from './decorations.ts'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { addKeyframe } from './keyframes.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Project } from './project.ts'
import { applyTextBlock, isTextBlockApplied } from './text-block-template.ts'
import { designLayers, TEXT_DESIGNS } from './text-designs/index.ts'
import {
  blockLayersOf,
  templateLayersOf,
  type TextBlockLayer,
} from './text-template-layers.ts'
import {
  applySavedTextTemplate,
  decodeTextTemplateLibrary,
  EMPTY_TEXT_TEMPLATE_LIBRARY,
  encodeTextTemplateLibrary,
  isSavedTextTemplateApplied,
  type SavedTextTemplate,
  saveTextTemplate,
} from './text-template-library.ts'
import { styleText, styleTextRange } from './text.ts'

const layers = (id: string, ...samples: string[]) => {
  const design = TEXT_DESIGNS.find((candidate) => candidate.id === id)
  if (!design) throw new Error(`There is no design ${id}`)
  return designLayers(design, samples)
}

const THREE = layers('stackedTags', 'a', 'b', 'c')
const TWO = layers('snowDay', 'x', 'y')

const options = { timeUs: 1_000_000, placeholder: 'Your text' }

const project = (words = 'Your text'): Project => ({
  ...projectWith(videoAsset('a', 10_000_000)),
  texts: [
    textOverlay('before', 0, 1_000_000),
    { ...textOverlay('t', 1_000_000, 4_000_000), text: words },
    textOverlay('after', 0, 1_000_000),
  ],
})

const block = (value: Project) =>
  value.texts.filter((text) => text.block !== undefined)
const firstSize = (value: Project) => block(value)[0]?.size ?? 0
const words = (value: Project) =>
  block(value).flatMap((text) => (isDecoration(text) ? [] : [text.text]))
const apply = (value: Project, next: readonly TextBlockLayer[], textId = 't') =>
  applyTextBlock(value, textId, next, options)

describe('applyTextBlock', () => {
  test('turns a new text into a block with sample words in its place', () => {
    const applied = apply(project(), THREE)

    expect(words(applied)).toEqual(['a', 'b', 'c'])
    expect(block(applied).map((text) => [text.startUs, text.endUs])).toEqual(
      Array.from({ length: 4 }, () => [1_000_000, 4_000_000])
    )
    expect(applied.texts.at(0)?.id).toBe('before')
    expect(applied.texts.at(-1)?.id).toBe('after')
    expect(applied.texts.filter((text) => text.id === 't')).toHaveLength(1)
    expect(new Set(applied.texts.map((text) => text.id)).size).toBe(6)
  })

  test('is a project that can be saved and opened', () => {
    const applied = apply(project(), TWO)

    expect(decodeProject(encodeProject(applied))).toEqual({
      _tag: 'Ok',
      project: applied,
      migratedFrom: null,
    })
  })

  test('puts the words of the user in the first slot', () => {
    expect(words(apply(project('Hello'), THREE))).toEqual(['Hello', 'b', 'c'])
  })

  test('keeps edited words by slot when the design changes', () => {
    const edited = styleText(apply(project(), THREE), 't-2', { text: 'Mine' })
    const slot = block(edited).findIndex((text) => text.text === 'Mine')
    const next = apply(styleText(edited, 't', { text: 'First' }), TWO)

    expect(slot).toBe(2)
    expect(words(next)).toEqual(['First', 'Mine'])
    expect(words(apply(next, THREE))).toEqual(['First', 'Mine', 'c'])
  })

  test('joins the words that have no slot instead of dropping them', () => {
    const edited = ['One', 'Two', 'Three'].reduce(
      (next, text, index) =>
        styleText(next, block(next)[index]?.id ?? '', { text }),
      apply(project(), THREE)
    )

    expect(words(apply(edited, TWO))).toEqual(['One', 'Two\nThree'])
  })

  test('replaces untouched sample words and decorations', () => {
    const next = apply(apply(project(), THREE), TWO)

    expect(words(next)).toEqual(['x', 'y'])
    expect(block(next).flatMap((text) => decorationOf(text) ?? [])).toEqual([
      'snowflake',
      'snowflake',
    ])
  })

  test('keeps the selected text whichever member it is', () => {
    const applied = apply(project(), THREE)

    expect(
      block(applied).every((member) =>
        apply(applied, TWO, member.id).texts.some(
          (text) => text.id === member.id
        )
      )
    ).toBe(true)
  })

  test('stays inside the canvas next to an edge', () => {
    const low = project()
    const applied = apply(
      {
        ...low,
        texts: low.texts.map((text) => ({ ...text, x: 0, y: 1 })),
      },
      THREE
    )

    expect(block(applied).every((text) => text.x > 0 && text.y < 1)).toBe(true)
  })

  test('shrinks to fit a narrow canvas', () => {
    const narrow = {
      ...project(),
      canvas: { width: 400, height: 1920, fps: 30 },
    }
    expect(firstSize(apply(narrow, THREE))).toBeLessThan(
      firstSize(apply(project(), THREE))
    )
  })

  test('keeps the motion of a keyframed text on every layer', () => {
    const target = { kind: 'text', id: 't' } as const
    const keyed = addKeyframe(
      addKeyframe(project(), target, 1_000_000),
      target,
      3_000_000
    )

    expect(
      block(apply(keyed, THREE)).map((text) =>
        text.keyframes.map((keyframe) => keyframe.offsetUs)
      )
    ).toEqual(Array.from({ length: 4 }, () => [0, 2_000_000]))
  })

  test('changes nothing when the design is already applied', () => {
    const applied = apply(project('Hello'), THREE)
    const placed = placeLinkedTexts(applied, 't', 1_000_000, {
      x: 0.4,
      y: 0.6,
      size: 0.03,
      rotation: 200,
    })

    expect(apply(applied, THREE)).toBe(applied)
    expect(apply(placed, THREE)).toBe(placed)
    expect(apply(placed, THREE, 't-2')).toBe(placed)
  })

  test('puts a layer that was changed alone back in the design', () => {
    const applied = apply(project(), THREE)
    const resized = resizeLinkedTexts(applied, 't', 1_000_000, 0.02)
    const aligned = styleText(applied, 't', { align: 'right' })
    const reworded = applyTextBlock(
      applied,
      't',
      layers('stackedTags', 'one', 'b', 'c'),
      options
    )

    expect(firstSize(apply(resized, THREE))).toBeCloseTo(firstSize(applied))
    expect(
      apply(aligned, THREE).texts.find((text) => text.id === 't')?.align
    ).toBe('center')
    expect(words(reworded)).toEqual(['one', 'b', 'c'])
  })

  test('keeps the word styles of words that did not change', () => {
    const styled = styleTextRange(project('Hello you'), 't', 0, 5, {
      color: '#ff0000',
    })
    const lead = apply(styled, THREE).texts.find((text) => text.id === 't')

    expect(lead?.spans).toEqual([{ start: 0, end: 5, color: '#ff0000' }])
  })

  test('leaves captions and unknown texts alone', () => {
    const captions = project()
    const captioned = {
      ...captions,
      texts: captions.texts.map((text) => ({
        ...text,
        group: 'captions' as const,
      })),
    }

    expect(apply(captioned, THREE)).toBe(captioned)
    expect(apply(captions, THREE, 'missing')).toBe(captions)
  })
})

describe('isTextBlockApplied', () => {
  test('knows the design of a block until it is restyled', () => {
    const applied = apply(project('Hello'), THREE)

    expect(isTextBlockApplied(block(applied), THREE)).toBe(true)
    expect(isTextBlockApplied(block(applied), TWO)).toBe(false)
    expect(
      isTextBlockApplied(
        block(styleText(applied, 't', { color: '#123456' })),
        THREE
      )
    ).toBe(false)
  })
})

const saved = (value: Project): SavedTextTemplate => ({
  id: 'mine',
  name: 'Mine',
  createdAt: 1,
  layers: templateLayersOf(value, 't', 1_000_000)!,
})

describe('a block saved as a template', () => {
  test('comes back with its layout, look and words', () => {
    const source = apply(project(), THREE)
    const template = saved(source)
    const applied = applySavedTextTemplate(project(), 't', template, options)

    expect(words(applied)).toEqual(['a', 'b', 'c'])
    expect(isSavedTextTemplateApplied(applied.texts, 't', template)).toBe(true)
    expect(
      block(applied).map((text) => [
        text.x.toFixed(4),
        text.y.toFixed(4),
        text.size.toFixed(4),
      ])
    ).toEqual(
      block(source).map((text) => [
        text.x.toFixed(4),
        text.y.toFixed(4),
        text.size.toFixed(4),
      ])
    )
  })

  test('survives the library file', () => {
    const library = saveTextTemplate(
      EMPTY_TEXT_TEMPLATE_LIBRARY,
      saved(apply(project(), THREE))
    )

    expect(
      library.templates.flatMap((template) => blockLayersOf(template.layers))
    ).toHaveLength(4)
    expect(
      decodeTextTemplateLibrary(encodeTextTemplateLibrary(library))
    ).toEqual({ _tag: 'Ok', library })
  })

  test('a single style restyles only the selected text of a block', () => {
    const applied = apply(project(), THREE)
    const style: SavedTextTemplate = {
      ...saved(project()),
      layers: templateLayersOf(project(), 't', 1_000_000)!,
    }
    const styled = applySavedTextTemplate(applied, 't', style, options)
    const changed = styled.texts.filter(
      (text, index) => text !== applied.texts[index]
    )

    expect(changed.map((text) => text.id)).toEqual(['t'])
    expect(changed[0]?.size).toBe(
      applied.texts.find((text) => text.id === 't')?.size
    )
    expect(isSavedTextTemplateApplied(styled.texts, 't', style)).toBe(true)
  })
})
