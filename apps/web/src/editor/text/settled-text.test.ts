import { expect, test } from 'bun:test'
import {
  addText,
  applyTextTemplate,
  createProject,
  insertClips,
  setTextLoop,
  textAnimationState,
} from '@trimo/core'
import { animatedTextId, settledText } from './settled-text'

const plain = addText(
  insertClips(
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
  ),
  'text-1',
  0,
  'Hello'
)
const popped = applyTextTemplate(plain, 'text-1', 'impact')
const selection = { scope: 'text', id: 'text-1' } as const

test('a settled text is fully drawn where its entrance starts', () => {
  const [text] = settledText(popped, 'text-1').texts
  expect(text && textAnimationState(text, 0)).toMatchObject({
    opacity: 1,
    scale: 1,
  })
})

test('a settled text stops looping', () => {
  const looping = setTextLoop(plain, 'text-1', { kind: 'pulse' })
  expect(animatedTextId(looping, selection)).toBe('text-1')
  expect(settledText(looping, 'text-1').texts[0]?.animLoop?.kind).toBe('none')
})

test('only a selected text with an animation needs settling', () => {
  expect(animatedTextId(popped, selection)).toBe('text-1')
  expect(animatedTextId(plain, selection)).toBeNull()
  expect(animatedTextId(popped, null)).toBeNull()
})
