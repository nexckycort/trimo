import { describe, expect, test } from 'bun:test'
import { toEngineTimeline } from './engine.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import { applyTextTemplate } from './text-templates.ts'
import { addText, DEFAULT_TEXT_BOX, styleText } from './text.ts'

const PINK = { color: '#ff5fa2', radius: 0.5, lines: true }
const project = () =>
  addText(projectWith(videoAsset('a', 5_000_000)), 't', 0, 'Hello')
const boxed = () => styleText(project(), 't', { box: PINK })

describe('text box', () => {
  test('a new text keeps the classic box', () => {
    expect(project().texts[0]).not.toHaveProperty('box')
    expect(project().texts[0]?.background).toBe(true)
  })

  test('sets a color, corners and one box per line', () => {
    expect(boxed().texts[0]?.box).toEqual(PINK)
    expect(toEngineTimeline(boxed()).texts[0]?.box).toEqual(PINK)
  })

  test('the same box changes nothing', () => {
    const current = boxed()

    expect(styleText(current, 't', { box: { ...PINK } })).toBe(current)
  })

  test('clamps the corners and keeps the last valid color', () => {
    expect(
      styleText(boxed(), 't', {
        box: { color: 'pink', radius: 9, lines: false },
      }).texts[0]?.box
    ).toEqual({ color: PINK.color, radius: 1, lines: false })
    expect(
      styleText(project(), 't', {
        box: { color: 'pink', radius: Number.NaN, lines: false },
      }).texts[0]?.box
    ).toEqual(DEFAULT_TEXT_BOX)
  })

  test('null goes back to the classic box', () => {
    const plain = project()

    expect(styleText(boxed(), 't', { box: null })).toEqual(plain)
    expect(styleText(plain, 't', { box: null })).toBe(plain)
  })

  test('a built-in style replaces the box with its own', () => {
    expect(
      applyTextTemplate(boxed(), 't', 'caption').texts[0]
    ).not.toHaveProperty('box')
  })

  test('survives a save', () => {
    expect(decodeProject(encodeProject(boxed()))).toEqual({
      _tag: 'Ok',
      project: boxed(),
      migratedFrom: null,
    })
  })

  test('a version 4 file keeps its texts as they were', async () => {
    const decoded = decodeProject(
      await Bun.file(
        new URL('../fixtures/projects/v4/texts-and-mask.json', import.meta.url)
      ).text()
    )

    expect(decoded._tag).toBe('Ok')
    if (decoded._tag !== 'Ok') return
    expect(decoded.migratedFrom).toBe(4)
    expect(decoded.project.texts.map((text) => text.background)).toEqual([
      true,
      false,
    ])
    expect(decoded.project.texts[0]).not.toHaveProperty('box')
    expect(decoded.project.overlays[0]?.mask?.shape).toBe('heart')
  })
})
