import { describe, expect, test } from 'bun:test'
import { setCaptionLinked } from './caption-group.ts'
import {
  addCaptions,
  type CaptionSegment,
  type CaptionWord,
} from './captions.ts'
import { toEngineTimeline } from './engine.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Project, TextOverlay } from './project.ts'
import { removeRanges } from './remove-ranges.ts'
import { setTextLoop, splitText, styleText, trimText } from './text.ts'

const YELLOW = '#ffd60a'

const spoken = (words: readonly CaptionWord[]): CaptionSegment => ({
  text: words.map((word) => word.text).join(' '),
  startUs: 0,
  endUs: words.at(-1)?.endUs ?? 0,
  words,
})

const word = (text: string, startUs: number): CaptionWord => ({
  text,
  startUs,
  endUs: startUs + 400_000,
})

const captioned = () =>
  styleText(
    addCaptions(
      projectWith(videoAsset('a', 10_000_000)),
      [
        spoken([
          word('hoy', 1_000_000),
          word('vamos', 1_700_000),
          word('ya', 2_100_000),
        ]),
      ],
      'classic',
      () => 'c'
    ),
    'c',
    { highlight: YELLOW }
  )

const captionOf = (project: Project) => {
  const [text] = project.texts
  if (!text) throw new Error('The project has no caption')
  return text
}

const change = (project: Project, patch: Partial<TextOverlay>): Project => ({
  ...project,
  texts: project.texts.map((text) => ({ ...text, ...patch })),
})

const shown = (project: Project) =>
  toEngineTimeline(project).texts.map((text) => [
    text.spans
      .filter((span) => span.color === YELLOW)
      .map((span) => text.text.slice(span.start, span.end))
      .join('+'),
    text.startUs,
    text.endUs,
  ])

describe('spoken word highlight', () => {
  test('colors each word from the moment it is said', () => {
    expect(shown(captioned())).toEqual([
      ['hoy', 1_000_000, 1_700_000],
      ['vamos', 1_700_000, 2_100_000],
      ['ya', 2_100_000, 2_500_000],
    ])
  })

  test('the pieces keep the id, so hiding the caption hides all of them', () => {
    const texts = toEngineTimeline(captioned()).texts
    expect(texts.map((text) => text.id)).toEqual(['c', 'c', 'c'])
    expect(texts[0]).not.toHaveProperty('highlight')
    expect(texts[0]).not.toHaveProperty('wordStartsUs')
  })

  test('a caption without a highlight stays in one piece', () => {
    expect(shown(styleText(captioned(), 'c', { highlight: null }))).toEqual([
      ['', 1_000_000, 2_500_000],
    ])
  })

  test('words of unknown timing share the caption by length', () => {
    const { wordStartsUs, ...text } = captionOf(captioned())
    expect(wordStartsUs).toHaveLength(3)
    const project = { ...captioned(), texts: [text] }
    const pieces = shown(project)
    expect(pieces.map(([spokenWord]) => spokenWord)).toEqual([
      'hoy',
      'vamos',
      'ya',
    ])
    expect(pieces[0]?.[1]).toBe(1_000_000)
    expect(pieces.at(-1)?.[2]).toBe(2_500_000)
  })

  test('fixing a word keeps its timing and adding one spreads them again', () => {
    expect(
      shown(styleText(captioned(), 'c', { text: 'hoy vemos ya' }))
    ).toEqual([
      ['hoy', 1_000_000, 1_700_000],
      ['vemos', 1_700_000, 2_100_000],
      ['ya', 2_100_000, 2_500_000],
    ])
    expect(
      shown(styleText(captioned(), 'c', { text: 'hoy nos vamos ya' }))
    ).toHaveLength(4)
  })

  test('trimming and splitting keep the words on their sound', () => {
    expect(shown(trimText(captioned(), 'c', 'start', 800_000))).toEqual([
      ['vamos', 1_800_000, 2_100_000],
      ['ya', 2_100_000, 2_500_000],
    ])
    expect(shown(splitText(captioned(), 'c', 1_800_000, 'd'))).toEqual([
      ['hoy', 1_000_000, 1_700_000],
      ['vamos', 1_700_000, 1_800_000],
      ['vamos', 1_800_000, 2_100_000],
      ['ya', 2_100_000, 2_500_000],
    ])
  })

  test('cutting a pause inside a caption moves only the words after it', () => {
    const project = captioned()
    const cut = removeRanges(
      project,
      project.clips[0]?.id ?? '',
      [{ startUs: 1_300_000, endUs: 1_600_000 }],
      () => 'rest'
    )
    expect(shown(cut)).toEqual([
      ['hoy', 1_000_000, 1_400_000],
      ['vamos', 1_400_000, 1_800_000],
      ['ya', 1_800_000, 2_200_000],
    ])
  })

  test('an entrance and an exit play whole on the first and the last piece', () => {
    const texts = toEngineTimeline(
      change(captioned(), {
        animIn: { kind: 'pop', durationUs: 800_000 },
        animOut: { kind: 'fade', durationUs: 500_000 },
      })
    ).texts
    expect(
      texts.map((text) => [
        text.startUs,
        text.endUs,
        text.animIn.kind,
        text.animOut.kind,
      ])
    ).toEqual([
      [1_000_000, 1_800_000, 'pop', 'none'],
      [1_800_000, 2_000_000, 'none', 'none'],
      [2_000_000, 2_500_000, 'none', 'fade'],
    ])
  })

  test('a loop or a reveal wins over the highlight', () => {
    expect(
      shown(setTextLoop(captioned(), 'c', { kind: 'pulse' }))
    ).toHaveLength(1)
    expect(
      shown(
        change(captioned(), {
          animIn: { kind: 'typewriter', durationUs: 800_000 },
        })
      )
    ).toHaveLength(1)
  })

  test('keyframes stay where they were in every piece', () => {
    const keyframe = {
      offsetUs: 900_000,
      x: 0.2,
      y: 0.2,
      size: 0.1,
      easing: 'linear',
    } as const
    const texts = toEngineTimeline(
      change(captioned(), { keyframes: [keyframe] })
    ).texts
    expect(
      texts.flatMap((text) =>
        text.keyframes.map((key) => text.startUs + key.offsetUs)
      )
    ).toEqual([1_900_000, 1_900_000, 1_900_000])
  })

  test('the own style of a word survives while it is said', () => {
    const texts = toEngineTimeline(
      change(captioned(), {
        spans: [{ start: 4, end: 9, color: '#ff453a', sizeScale: 1.5 }],
      })
    ).texts
    expect(texts[0]?.spans).toEqual([
      { start: 0, end: 3, color: YELLOW },
      { start: 4, end: 9, color: '#ff453a', sizeScale: 1.5 },
    ])
    expect(texts[1]?.spans).toEqual([
      { start: 4, end: 9, color: YELLOW, sizeScale: 1.5 },
    ])
  })

  test('linking a caption again takes the highlight of the group', () => {
    const caption = captionOf(captioned())
    const plain = captionOf(styleText(captioned(), 'c', { highlight: null }))
    const linkedTo = (group: TextOverlay, own: TextOverlay) =>
      setCaptionLinked(
        {
          ...captioned(),
          texts: [group, { ...own, id: 'own', unlinked: true }],
        },
        'own',
        true
      ).texts[1]
    expect(linkedTo(caption, plain)?.highlight).toBe(YELLOW)
    expect(linkedTo(plain, caption)).not.toHaveProperty('highlight')
  })

  test('an invalid color changes nothing', () => {
    const project = captioned()
    expect(styleText(project, 'c', { highlight: 'red' })).toBe(project)
  })
})

describe('project files', () => {
  test('the highlight survives a save', () => {
    const project = captioned()
    expect(decodeProject(encodeProject(project))).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
  })

  test('a version 6 file keeps its captions as they were', async () => {
    const file = Bun.file(
      new URL('../fixtures/projects/v6/captions.json', import.meta.url)
    )
    const decoded = decodeProject(await file.text())
    expect(decoded).toMatchObject({ _tag: 'Ok', migratedFrom: 6 })
    if (decoded._tag !== 'Ok') return
    expect(decoded.project.texts).toEqual((await file.json()).texts)
    expect(toEngineTimeline(decoded.project).texts).toHaveLength(3)
  })
})
