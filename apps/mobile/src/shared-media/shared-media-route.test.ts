import { expect, test } from 'bun:test'
import { isMediaFile } from '@/lib/media-files'
import {
  isShareIntent,
  sharedMediaPath,
  sharedMediaUris,
} from './shared-media-route'

const video =
  'content://com.android.providers.downloads.documents/document/msf%3A1000000055'
const photo = 'content://media/external/images/media/12?name=a,b%20c'

const readByTheScreen = (path: string) =>
  sharedMediaUris(
    decodeURIComponent(
      new URL(path, 'trimo://app').searchParams.get('media') ?? ''
    )
  )

test('every shared file keeps its address and order through the route', () => {
  expect(readByTheScreen(sharedMediaPath([video, photo]))).toEqual([
    video,
    photo,
  ])
})

test('a video or photo is told apart from a project file', () => {
  expect(isMediaFile('file:///Inbox/My%20clip.MOV')).toBe(true)
  expect(isMediaFile('file:///Inbox/photo.heic')).toBe(true)
  expect(isMediaFile('file:///Inbox/holiday.trimo')).toBe(false)
  expect(isMediaFile('content://downloads/12')).toBe(false)
})

test('only the address the share sheet opens counts as a share', () => {
  expect(isShareIntent('trimo://expo-sharing')).toBe(true)
  expect(isShareIntent('trimo://filter?d=expo-sharing')).toBe(false)
  expect(isShareIntent('trimo:///')).toBe(false)
})
