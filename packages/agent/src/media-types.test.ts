import { expect, test } from 'bun:test'
import {
  MEDIA_MIME_TYPES,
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
  const extensions = Object.values(MEDIA_TYPES).flat()
  expect(Object.keys(MEDIA_MIME_TYPES).sort()).toEqual(extensions.toSorted())
  expect(mediaMimeType('.MP4')).toBe('video/mp4')
  expect(mediaMimeType('exe')).toBe('application/octet-stream')
  expect(SUPPORTED_MEDIA_HINT.split(', ')).toEqual(extensions)
})
