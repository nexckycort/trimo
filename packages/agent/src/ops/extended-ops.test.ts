import { expect, test } from 'bun:test'
import { addText, createProject, insertClips, type Asset } from '@trimo/core'
import { handleExtendedOp } from './extended-ops.ts'

const asset: Asset = {
  id: 'asset',
  uri: 'media/a.mp4',
  kind: 'video',
  durationUs: 8_000_000,
  width: 1920,
  height: 1080,
}
const project = createProject({ id: 'p', name: 'P', now: 0 })
const withClip = insertClips(
  project,
  [
    { clipId: 'clip', asset },
    { clipId: 'other', asset },
  ],
  0
)
const nextId = () => 'generated'

test('set_stabilization updates a video clip', () => {
  expect(
    handleExtendedOp(
      withClip,
      { op: 'set_stabilization', clipId: 'clip', level: 'medium' },
      nextId
    ).clips[0]?.stabilize
  ).toEqual({ strength: 0.6 })
})

test('clip_to_overlay moves a clip to the overlay lane', () => {
  expect(
    handleExtendedOp(
      withClip,
      { op: 'clip_to_overlay', clipId: 'clip', overlayId: 'over' },
      nextId
    ).overlays[0]?.id
  ).toBe('over')
})

test('clip_to_overlay leaves the project unchanged for a duplicate id', () => {
  expect(
    handleExtendedOp(
      withClip,
      { op: 'clip_to_overlay', clipId: 'clip', overlayId: 'other' },
      nextId
    )
  ).toBe(withClip)
})

test('extract_audio creates an audio clip', () => {
  expect(
    handleExtendedOp(
      withClip,
      { op: 'extract_audio', clipId: 'clip', audioId: 'audio' },
      nextId
    ).audioClips[0]?.id
  ).toBe('audio')
})

test('extract_audio leaves the project unchanged for a duplicate id', () => {
  expect(
    handleExtendedOp(
      withClip,
      { op: 'extract_audio', clipId: 'clip', audioId: 'other' },
      nextId
    )
  ).toBe(withClip)
})

test('duplicate_text creates a copy with a new id', () => {
  const withText = addText(withClip, 'text', 0, 'hello')
  expect(
    handleExtendedOp(
      withText,
      { op: 'duplicate_text', textId: 'text', newTextId: 'copy' },
      nextId
    ).texts.map((text) => text.id)
  ).toEqual(['text', 'copy'])
})
