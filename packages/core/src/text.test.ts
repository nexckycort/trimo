import { describe, expect, test } from 'bun:test'
import { addAudioClip } from './audio.ts'
import { audioAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import { createProject, MAX_TEXT_LOOP_SPEED } from './project.ts'
import {
  addText,
  chooseTextAnimation,
  DEFAULT_TEXT_ANIMATION,
  deleteText,
  duplicateText,
  MAX_STROKE_WIDTH,
  MAX_TEXT_ANIMATION_US,
  MAX_TEXT_SIZE,
  MIN_STROKE_WIDTH,
  MIN_TEXT_ANIMATION_US,
  MIN_TEXT_SIZE,
  MIN_TEXT_US,
  moveText,
  positionText,
  rotateText,
  setTextAnimation,
  setTextLoop,
  styleText,
  styleTextRange,
  SYSTEM_FONT,
  TEXT_DEFAULT_US,
  textRotationOf,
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
        font: SYSTEM_FONT,
        align: 'center',
        stroke: null,
        shadow: false,
        animIn: DEFAULT_TEXT_ANIMATION,
        animOut: DEFAULT_TEXT_ANIMATION,
      },
    ])
  })

  test('can start past the video while the music still plays', () => {
    const project = addAudioClip(
      projectWith(videoAsset('a', 2_000_000)),
      audioAsset('song', 10_000_000),
      'music',
      0
    )

    expect(addText(project, 'late', 6_000_000, 'Hi').texts[0]).toMatchObject({
      startUs: 6_000_000,
      endUs: 6_000_000 + TEXT_DEFAULT_US,
    })
  })

  test('takes an initial style, like a large emoji without a box', () => {
    const project = addText(
      projectWith(videoAsset('a', 10_000_000)),
      'emoji',
      0,
      '🎉',
      { size: 0.15, background: false }
    )

    expect(project.texts[0]).toMatchObject({
      text: '🎉',
      size: 0.15,
      background: false,
    })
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

describe('styleText typography', () => {
  test('sets the font, alignment and shadow', () => {
    const text = title(
      styleText(withTitle(), 'title', {
        font: 'BebasNeue-Regular',
        align: 'left',
        shadow: true,
      })
    )

    expect([text.font, text.align, text.shadow]).toEqual([
      'BebasNeue-Regular',
      'left',
      true,
    ])
  })

  test('an empty font keeps the previous one', () => {
    const project = withTitle()

    expect(styleText(project, 'title', { font: '' })).toBe(project)
  })

  test('adds, clamps and removes the stroke', () => {
    const stroked = styleText(withTitle(), 'title', {
      stroke: { color: '#000000', width: 1 },
    })

    expect(title(stroked).stroke).toEqual({
      color: '#000000',
      width: MAX_STROKE_WIDTH,
    })
    expect(
      title(styleText(stroked, 'title', { stroke: { color: 'red', width: 0 } }))
        .stroke
    ).toEqual({ color: '#000000', width: MIN_STROKE_WIDTH })
    expect(title(styleText(stroked, 'title', { stroke: null })).stroke).toBe(
      null
    )
  })

  test('an identical stroke changes nothing', () => {
    const stroked = styleText(withTitle(), 'title', {
      stroke: { color: '#000000', width: 0.1 },
    })

    expect(
      styleText(stroked, 'title', { stroke: { color: '#000000', width: 0.1 } })
    ).toBe(stroked)
  })
})

const inDurationUs = (durationUs: number) =>
  title(setTextAnimation(withTitle(), 'title', 'in', { durationUs })).animIn
    .durationUs

describe('styleTextRange', () => {
  test('gives one word its own font, color and size', () => {
    const project = styleTextRange(
      addText(withTitle(), 'two', 0, 'hola mundo'),
      'two',
      5,
      10,
      { font: 'Anton-Regular', color: '#ffd60a', sizeScale: 1.5 }
    )

    expect(project.texts[1]?.spans).toEqual([
      {
        start: 5,
        end: 10,
        font: 'Anton-Regular',
        color: '#ffd60a',
        sizeScale: 1.5,
      },
    ])
  })

  test('a style that changes nothing keeps the same project', () => {
    const project = withTitle()

    expect(styleTextRange(project, 'title', 0, 5, { color: null })).toBe(
      project
    )
    expect(styleTextRange(project, 'missing', 0, 5, { color: '#000000' })).toBe(
      project
    )
  })

  test('editing the text keeps each word’s style on that word', () => {
    const styled = styleTextRange(
      addText(withTitle(), 'two', 0, 'hola mundo'),
      'two',
      5,
      10,
      { color: '#ffd60a' }
    )
    const edited = styleText(styled, 'two', { text: '¡hola mundo!' })

    expect(edited.texts[1]?.spans).toEqual([
      { start: 6, end: 12, color: '#ffd60a' },
    ])
  })

  test('styled words survive a save and load, and files without them still load', () => {
    const project = styleTextRange(withTitle(), 'title', 0, 2, {
      color: '#ff453a',
    })
    const json = encodeProject(project)

    expect(decodeProject(json)).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
    expect(decodeProject(encodeProject(withTitle()))._tag).toBe('Ok')
    expect(
      decodeProject(json.replace('"start":0,"end":2', '"start":2,"end":2'))._tag
    ).toBe('Corrupt')
  })
})

describe('setTextAnimation', () => {
  test('sets the in and out animations separately', () => {
    const project = setTextAnimation(
      setTextAnimation(withTitle(), 'title', 'in', { kind: 'typewriter' }),
      'title',
      'out',
      { kind: 'fade', durationUs: 800_000 }
    )

    expect([title(project).animIn, title(project).animOut]).toEqual([
      { kind: 'typewriter', durationUs: DEFAULT_TEXT_ANIMATION.durationUs },
      { kind: 'fade', durationUs: 800_000 },
    ])
  })

  test('the duration is rounded and clamped', () => {
    expect(inDurationUs(10)).toBe(MIN_TEXT_ANIMATION_US)
    expect(inDurationUs(60_000_000)).toBe(MAX_TEXT_ANIMATION_US)
    expect(inDurationUs(500_000.4)).toBe(500_000)
  })

  test('returns the same project when nothing changes', () => {
    const project = withTitle()

    expect(setTextAnimation(project, 'title', 'in', { kind: 'none' })).toBe(
      project
    )
    expect(
      setTextAnimation(project, 'title', 'out', { durationUs: Number.NaN })
    ).toBe(project)
    expect(setTextAnimation(project, 'missing', 'in', { kind: 'fade' })).toBe(
      project
    )
  })
})

describe('chooseTextAnimation', () => {
  test('typing takes longer for a longer text and a fade goes back', () => {
    const typed = chooseTextAnimation(withTitle(), 'title', 'in', 'typewriter')
    expect(title(typed).animIn).toEqual({
      kind: 'typewriter',
      durationUs: title(typed).text.length * 70_000,
    })
    const faded = chooseTextAnimation(typed, 'title', 'in', 'fade')
    expect(title(faded).animIn.durationUs).toBe(
      DEFAULT_TEXT_ANIMATION.durationUs
    )
  })

  test('replacing or removing an effect keeps the text', () => {
    const before = title(withTitle())
    const removed = chooseTextAnimation(
      chooseTextAnimation(withTitle(), 'title', 'out', 'blur'),
      'title',
      'out',
      'none'
    )
    expect(title(removed)).toEqual(before)
  })
})

describe('typewriter options', () => {
  test('the unit and the cursor are kept when the duration changes', () => {
    const project = setTextAnimation(
      setTextAnimation(withTitle(), 'title', 'in', {
        kind: 'typewriter',
        unit: 'word',
        cursor: true,
      }),
      'title',
      'in',
      { durationUs: 6_000_000 }
    )
    expect(title(project).animIn).toEqual({
      kind: 'typewriter',
      durationUs: 6_000_000,
      unit: 'word',
      cursor: true,
    })
  })
})

describe('setTextLoop', () => {
  test('sets the loop and clamps its speed', () => {
    const project = setTextLoop(withTitle(), 'title', {
      kind: 'pulse',
      speed: 99,
    })
    expect(title(project).animLoop).toEqual({
      kind: 'pulse',
      speed: MAX_TEXT_LOOP_SPEED,
    })
    expect(setTextLoop(project, 'title', { kind: 'pulse' })).toBe(project)
  })

  test('survives saving the project', () => {
    const project = setTextLoop(withTitle(), 'title', { kind: 'wave' })
    const decoded = decodeProject(encodeProject(project))
    expect(decoded._tag === 'Ok' && decoded.project).toEqual(project)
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

describe('duplicateText', () => {
  test('puts a copy with a new id right after the original in time', () => {
    const project = addText(withTitle(), 'caption', 6_000_000, 'Bye')

    const texts = duplicateText(project, 'title', 'copy').texts

    expect(texts.map((text) => text.id)).toEqual(['title', 'copy', 'caption'])
    expect(texts[1]).toEqual({
      ...title(project),
      id: 'copy',
      startUs: 4_000_000,
      endUs: 7_000_000,
    })
  })

  test('keeps the copy inside the project when there is no room after', () => {
    const copy = duplicateText(withTitle(6_000_000), 'title', 'copy').texts[1]

    expect([copy?.startUs, copy?.endUs]).toEqual([7_000_000, 10_000_000])
  })

  test('returns the same project for an unknown text', () => {
    const project = withTitle()

    expect(duplicateText(project, 'missing', 'copy')).toBe(project)
  })
})

describe('rotateText', () => {
  test('starts upright and wraps the angle into -180..180', () => {
    const project = withTitle()
    expect(textRotationOf(title(project))).toBe(0)
    expect(title(rotateText(project, 'title', 200)).rotation).toBe(-160)
    expect(title(rotateText(project, 'title', -30)).rotation).toBe(-30)
  })

  test('keeps the project when the angle does not change', () => {
    const project = withTitle()
    expect(rotateText(project, 'title', 0)).toBe(project)
    expect(rotateText(project, 'title', 360)).toBe(project)
    expect(rotateText(project, 'title', Number.NaN)).toBe(project)
  })
})
