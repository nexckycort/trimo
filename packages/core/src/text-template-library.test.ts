import { describe, expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { addProjectFont } from './font-library.ts'
import type { Project } from './project.ts'
import { setTextPlacementAt } from './text-placement.ts'
import { textTemplateLayerOf } from './text-template-layers.ts'
import {
  applySavedTextTemplate,
  decodeTextTemplateLibrary,
  deleteTextTemplate,
  EMPTY_TEXT_TEMPLATE_LIBRARY,
  encodeTextTemplateLibrary,
  favoriteTextLooks,
  isSavedTextTemplateApplied,
  renameTextTemplate,
  type SavedTextTemplate,
  saveTextTemplate,
  toggleFavoriteTextTemplate,
} from './text-template-library.ts'
import {
  addText,
  rotateText,
  setTextAnimation,
  setTextLoop,
  styleText,
  styleTextRange,
  SYSTEM_FONT,
  updateText,
} from './text.ts'

const FONT = { id: 'imported-1', name: 'Mine', uri: 'file:///fonts/1.ttf' }

const withTexts = () =>
  addText(
    addText(projectWith(videoAsset('a', 10_000_000)), 'source', 0, 'Hello'),
    'target',
    4_000_000,
    'Other words'
  )

const textOf = (project: Project, id: string) => {
  const text = project.texts.find((candidate) => candidate.id === id)
  if (!text) throw new Error(`The project has no text ${id}`)
  return text
}

const styled = () =>
  [
    (project: Project) =>
      styleText(project, 'source', {
        font: 'Anton-Regular',
        color: '#ffd60a',
        background: false,
        stroke: { color: '#3a0ca3', width: 0.18 },
        shadow: true,
        align: 'left',
        size: 0.09,
      }),
    (project: Project) => rotateText(project, 'source', 12),
    (project: Project) =>
      setTextAnimation(project, 'source', 'in', {
        kind: 'typewriter',
        durationUs: 900_000,
        unit: 'word',
        cursor: true,
      }),
    (project: Project) =>
      setTextAnimation(project, 'source', 'out', { kind: 'fade' }),
    (project: Project) =>
      setTextLoop(project, 'source', { kind: 'pulse', speed: 2 }),
  ].reduce((project, change) => change(project), withTexts())

const saved = (project: Project, timeUs = 0): SavedTextTemplate => ({
  id: 'mine',
  name: 'Mine',
  createdAt: 1,
  layers: [textTemplateLayerOf(textOf(project, 'source'), timeUs)],
})

const LOOK = [
  'font',
  'color',
  'background',
  'stroke',
  'shadow',
  'align',
  'size',
  'rotation',
  'animIn',
  'animOut',
  'animLoop',
] as const

const library = saveTextTemplate(EMPTY_TEXT_TEMPLATE_LIBRARY, saved(styled()))

describe('applySavedTextTemplate', () => {
  test('copies the whole look and keeps the words, timing and position', () => {
    const project = styled()
    const before = textOf(project, 'target')
    const source = textOf(project, 'source')
    const applied = applySavedTextTemplate(project, 'target', saved(project), {
      timeUs: 5_000_000,
      fonts: [],
    })
    expect(textOf(applied, 'target')).toEqual({
      ...before,
      ...Object.fromEntries(LOOK.map((field) => [field, source[field]])),
    })
    expect(textOf(applied, 'source')).toBe(source)
  })

  test('returns the same project when the look is already applied', () => {
    const project = styled()
    const once = applySavedTextTemplate(project, 'target', saved(project), {
      timeUs: 0,
      fonts: [],
    })
    expect(
      applySavedTextTemplate(once, 'target', saved(project), {
        timeUs: 0,
        fonts: [],
      })
    ).toBe(once)
  })

  test('returns the same project for a missing text', () => {
    const project = styled()
    expect(
      applySavedTextTemplate(project, 'missing', saved(project), {
        timeUs: 0,
        fonts: [FONT],
      })
    ).toBe(project)
  })

  test('replaces the loop and the options of an animation', () => {
    const plain = saved(withTexts())
    const applied = textOf(
      applySavedTextTemplate(styled(), 'source', plain, {
        timeUs: 0,
        fonts: [],
      }),
      'source'
    )
    expect(applied.animIn).toEqual({ kind: 'none', durationUs: 400_000 })
    expect(applied.animLoop).toEqual({ kind: 'none', speed: 1 })
    expect(applied.rotation).toBe(0)
  })

  test('keeps the word styles of the text it is applied to', () => {
    const project = styleTextRange(styled(), 'target', 0, 5, {
      color: '#ff453a',
    })
    const applied = applySavedTextTemplate(project, 'target', saved(project), {
      timeUs: 0,
      fonts: [],
    })
    expect(textOf(applied, 'target').spans).toEqual(
      textOf(project, 'target').spans
    )
  })

  test('styles every linked caption', () => {
    const captioned = withTexts()
    const applied = applySavedTextTemplate(
      { ...captioned, texts: captioned.texts.map(asCaption) },
      'target',
      saved(styled()),
      { timeUs: 0, fonts: [] }
    )
    expect(applied.texts.map((text) => [text.font, text.size])).toEqual([
      ['Anton-Regular', 0.09],
      ['Anton-Regular', 0.09],
    ])
  })

  test('adds an imported font from the library to the project', () => {
    const project = styleText(withTexts(), 'source', { font: FONT.id })
    const applied = applySavedTextTemplate(
      withTexts(),
      'target',
      saved(project),
      { timeUs: 0, fonts: [FONT] }
    )
    expect(textOf(applied, 'target').font).toBe(FONT.id)
    expect(applied.fonts).toEqual({ [FONT.id]: FONT })
  })

  test('uses an imported font that only the project still has', () => {
    const project = addProjectFont(
      styleText(withTexts(), 'source', { font: FONT.id }),
      FONT
    )
    const applied = applySavedTextTemplate(project, 'target', saved(project), {
      timeUs: 0,
      fonts: [],
    })
    expect(textOf(applied, 'target').font).toBe(FONT.id)
  })

  test('falls back to the system font when the imported font is gone', () => {
    const project = styleText(withTexts(), 'source', { font: FONT.id })
    const applied = applySavedTextTemplate(
      withTexts(),
      'target',
      saved(project),
      { timeUs: 0, fonts: [] }
    )
    expect(textOf(applied, 'target').font).toBe(SYSTEM_FONT)
    expect(applied.fonts).toBeUndefined()
  })
})

describe('textTemplateLayerOf', () => {
  test('saves the size shown at the playhead, without the keyframes', () => {
    const project = setTextPlacementAt(
      updateText(withTexts(), 'source', (text) => ({
        ...text,
        keyframes: [
          { offsetUs: 0, x: 0.5, y: 0.5, size: 0.05, easing: 'linear' },
        ],
      })),
      'source',
      1_000_000,
      { size: 0.1 }
    )
    const layer = textTemplateLayerOf(textOf(project, 'source'), 1_000_000)
    expect(layer.size).toBe(0.1)
    expect(Object.keys(layer).sort()).toEqual(['kind', ...LOOK].sort())
  })
})

describe('isSavedTextTemplateApplied', () => {
  test('matches until the text is restyled', () => {
    const project = styled()
    const template = saved(project)
    expect(isSavedTextTemplateApplied(project.texts, 'source', template)).toBe(
      true
    )
    expect(
      isSavedTextTemplateApplied(
        styleText(project, 'source', { size: 0.05 }).texts,
        'source',
        template
      )
    ).toBe(false)
  })
})

describe('the library', () => {
  test('puts the newest template first with a clean name', () => {
    const next = saveTextTemplate(library, {
      ...saved(styled()),
      id: 'second',
      name: '  Second  ',
    })
    expect(next.templates.map((template) => template.name)).toEqual([
      'Second',
      'Mine',
    ])
    expect(saveTextTemplate(library, { ...saved(styled()), name: ' ' })).toBe(
      library
    )
  })

  test('renames and deletes a template', () => {
    expect(
      renameTextTemplate(library, 'mine', ' Intro ').templates[0]?.name
    ).toBe('Intro')
    expect(renameTextTemplate(library, 'mine', '  ')).toBe(library)
    expect(deleteTextTemplate(library, 'mine').templates).toEqual([])
  })

  test('keeps favorites in the order they were added', () => {
    const favorites = ['retro', 'stackedTags', 'unknown'].reduce(
      toggleFavoriteTextTemplate,
      library
    ).favorites
    expect(favoriteTextLooks(favorites).map((item) => item.id)).toEqual([
      'retro',
      'stackedTags',
    ])
    expect(
      toggleFavoriteTextTemplate({ ...library, favorites }, 'retro').favorites
    ).toEqual(['stackedTags', 'unknown'])
  })
})

describe('decodeTextTemplateLibrary', () => {
  test('reads back what it writes', () => {
    expect(
      decodeTextTemplateLibrary(encodeTextTemplateLibrary(library))
    ).toEqual({ _tag: 'Ok', library })
  })

  test('migrates a file saved by version 1', async () => {
    const old = Bun.file(
      new URL('../fixtures/text-templates/v1.json', import.meta.url)
    )

    expect(decodeTextTemplateLibrary(await old.text())).toEqual({
      _tag: 'Ok',
      library: { ...(await old.json()), version: 2 },
    })
  })

  test('tells a newer file from a damaged one', () => {
    expect(
      decodeTextTemplateLibrary('{"version":3,"templates":"changed"}')
    ).toEqual({ _tag: 'FromNewerVersion' })
    expect(
      [
        '',
        '{"version":1',
        '{"version":1,"favorites":[],"templates":[{"id":"a"}]}',
        '{"favorites":[],"templates":[]}',
      ].map((json) => decodeTextTemplateLibrary(json)._tag)
    ).toEqual(['Corrupt', 'Corrupt', 'Corrupt', 'Corrupt'])
  })
})

const asCaption = (text: Project['texts'][number]) => ({
  ...text,
  group: 'captions' as const,
})
