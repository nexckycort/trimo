import { describe, expect, test } from 'bun:test'
import {
  addOverlay,
  addText,
  applyTextBlock,
  applyTextTemplate,
  createProject,
  designLayers,
  insertClips,
  rotateText,
  setTransformAt,
  TEXT_DESIGNS,
} from '@trimo/core'
import {
  grabsBlockCorner,
  grabsBlockWords,
  previewHitAt,
  previewTargets,
} from './preview-hit'

const FRAME = { width: 400, height: 800 }

const withClip = insertClips(
  createProject({ id: 'p1', name: 'Test', now: 0 }),
  [
    {
      clipId: 'clip-1',
      asset: {
        id: 'a1',
        uri: 'file:///media/a1.mp4',
        kind: 'video',
        durationUs: 5_000_000,
        width: 1080,
        height: 1920,
      },
    },
  ],
  0
)

const sticker = (id: string) =>
  ({
    id,
    uri: `file:///media/${id}.png`,
    kind: 'image',
    durationUs: 0,
    width: 100,
    height: 100,
  }) as const

const project = addText(
  setTransformAt(
    setTransformAt(
      addOverlay(
        addOverlay(withClip, sticker('s1'), 'under', 0),
        sticker('s2'),
        'over',
        0
      ),
      'under',
      0,
      { x: 0.5, y: 0.3, scale: 0.5, rotation: 0 }
    ),
    'over',
    0,
    { x: 0.6, y: 0.3, scale: 0.5, rotation: 0 }
  ),
  'text-1',
  0,
  'Hello'
)

const hitAt = (
  x: number,
  y: number,
  timeUs = 1_000_000,
  selected: Parameters<typeof previewHitAt>[4] = null,
  from = project
) => previewHitAt(previewTargets(from), { x, y }, FRAME, timeUs, selected)

describe('previewHitAt', () => {
  test('a tap on a text selects the text', () => {
    expect(hitAt(200, 640)).toEqual({ scope: 'text', id: 'text-1' })
  })

  test('the last overlay wins where overlays overlap', () => {
    expect(hitAt(220, 240)).toEqual({ scope: 'overlay', id: 'over' })
    expect(hitAt(110, 240)).toEqual({ scope: 'overlay', id: 'under' })
  })

  test('a tap on the video selects the clip under the playhead', () => {
    expect(hitAt(200, 450)).toEqual({ scope: 'clip', id: 'clip-1' })
  })

  test('a tap outside every item clears the selection', () => {
    expect(hitAt(200, 450, 6_000_000)).toBeNull()
  })

  test('items outside their time range are not hit', () => {
    expect(hitAt(200, 640, 4_000_000)).toEqual({ scope: 'clip', id: 'clip-1' })
  })

  test('a tap near the selected item keeps it over the items above', () => {
    const selected = { scope: 'overlay', id: 'under' } as const
    expect(hitAt(220, 240, 1_000_000, selected)).toEqual(selected)
  })

  test('the selected item is kept even outside its time range', () => {
    const selected = { scope: 'text', id: 'text-1' } as const
    expect(hitAt(200, 640, 4_000_000, selected)).toEqual(selected)
  })

  test('a selected text keeps its full box where its entrance starts', () => {
    const selected = { scope: 'text', id: 'text-1' } as const
    const popped = applyTextTemplate(project, 'text-1', 'impact')
    expect(hitAt(260, 640, 0, selected, popped)).toEqual(selected)
    expect(hitAt(260, 640, 0, null, popped)).toEqual({
      scope: 'clip',
      id: 'clip-1',
    })
  })

  test('a rotated text is hit along its rotated box', () => {
    const turned = rotateText(project, 'text-1', 90)
    expect(hitAt(200, 590, 1_000_000, null, turned)).toEqual({
      scope: 'text',
      id: 'text-1',
    })
    expect(hitAt(140, 640, 1_000_000, null, turned)).toEqual({
      scope: 'clip',
      id: 'clip-1',
    })
  })
})

const found = <T>(item: T | undefined): T => {
  if (item === undefined) throw new Error('The project has no such text')
  return item
}

describe('a text block', () => {
  const block = applyTextBlock(
    addText(withClip, 't', 0, 'Your text'),
    't',
    designLayers(
      found(TEXT_DESIGNS.find((design) => design.id === 'comicBurst')),
      ['small', 'BIG']
    ),
    { timeUs: 0, placeholder: 'Your text' }
  )
  const targets = previewTargets(block)
  const big = found(block.texts.find((text) => text.text === 'BIG'))
  const burst = found(block.texts.at(0))
  const at = (text: typeof big, dx = 0, dy = 0) => ({
    x: text.x * FRAME.width + dx,
    y: text.y * FRAME.height + dy,
  })
  const select = (text: typeof big) => ({ scope: 'text', id: text.id }) as const
  const TIME = 1_000_000

  test('picks its words before the decoration behind them', () => {
    expect(previewHitAt(targets, at(big), FRAME, TIME, null)).toEqual(
      select(big)
    )
    expect(previewHitAt(targets, at(burst, 0, 110), FRAME, TIME, null)).toEqual(
      select(burst)
    )
  })

  test('a tap on another layer selects it and a tap beside them changes nothing', () => {
    expect(previewHitAt(targets, at(big), FRAME, TIME, select(burst))).toEqual(
      select(big)
    )
    expect(
      previewHitAt(targets, at(burst, 160, 0), FRAME, TIME, select(burst))
    ).toEqual(select(burst))
  })

  test('only a tap on the selected words edits them', () => {
    const edits = (point: { x: number; y: number }, text: typeof big) =>
      grabsBlockWords(targets, point, FRAME, TIME, select(text))
    expect(edits(at(big), big)).toBe(true)
    expect(edits(at(big), burst)).toBe(false)
    expect(edits(at(burst, 0, 110), burst)).toBe(false)
    expect(
      grabsBlockWords(
        previewTargets(project),
        { x: 200, y: 640 },
        FRAME,
        TIME,
        {
          scope: 'text',
          id: 'text-1',
        }
      )
    ).toBe(false)
  })

  test('its corner buttons are not taps on its layers', () => {
    const corner = (point: { x: number; y: number }) =>
      grabsBlockCorner(targets, point, FRAME, TIME, select(big), { x: 0, y: 0 })
    const target = found(
      targets.texts.find((candidate) => candidate.text.id === big.id)
    )
    const box = target.block
    if (!box) throw new Error('The text has no block box')
    const em = big.size * FRAME.height
    const center = at(big, box.dx * big.size * FRAME.width, box.dy * em)
    const turn = ((big.rotation ?? 0) * Math.PI) / 180
    const right = (box.width * em) / 2
    const top = (-box.height * em) / 2
    expect(corner(center)).toBe(false)
    expect(
      corner({
        x: center.x + right * Math.cos(turn) - top * Math.sin(turn),
        y: center.y + right * Math.sin(turn) + top * Math.cos(turn),
      })
    ).toBe(true)
  })

  test('is hit where it is drawn while its entrance starts', () => {
    expect(previewHitAt(targets, at(big), FRAME, 0, select(burst))).toEqual({
      scope: 'text',
      id: big.id,
    })
  })
})
