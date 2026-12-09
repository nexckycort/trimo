import { expect, test } from 'bun:test'
import {
  MEDIA_TYPES,
  mediaKind,
  mediaMimeType,
  SUPPORTED_MEDIA_HINT,
} from './media-types.ts'

test('classifies supported media extensions', () => {
  expect(mediaKind('.MP4')).toBe('video')
  expect(mediaKind('png')).toBe('image')
  expect(mediaKind('wav')).toBe('audio')
  expect(mediaKind('exe')).toBeNull()
  expect(Object.values(MEDIA_TYPES).flat().length).toBe(19)
  expect(mediaMimeType('.MP4')).toBe('video/mp4')
  expect(mediaMimeType('exe')).toBe('application/octet-stream')
  expect(SUPPORTED_MEDIA_HINT.split(', ')).toHaveLength(19)
})
