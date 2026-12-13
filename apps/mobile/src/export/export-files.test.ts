import { expect, test } from 'bun:test'
import {
  addCaptionCues,
  type Asset,
  createProject,
  defaultExportSettings,
  insertClips,
} from '@trimo/core'
import {
  baseNameOf,
  containerOf,
  fcpxmlFile,
  fileKind,
  safeFileName,
  subtitleFiles,
} from './export-files'

const asset: Asset = {
  id: 'a',
  uri: 'file:///media/holiday.mp4',
  kind: 'video',
  durationUs: 10_000_000,
  width: 1920,
  height: 1080,
}

const plain = insertClips(
  createProject({ id: 'p1', name: 'Test', now: 0 }),
  [{ clipId: 'clip-a', asset }],
  0
)

const captioned = addCaptionCues(
  plain,
  [{ text: 'Hola mundo', startUs: 1_000_000, endUs: 2_500_000 }],
  'classic',
  (index) => `caption-${index}`
)

test('every kind of export maps to a container', () => {
  const defaults = defaultExportSettings(plain)
  expect(containerOf(defaults)).toBe('mp4')
  expect(containerOf({ ...defaults, format: 'gif' })).toBe('gif')
  expect(containerOf({ ...defaults, format: 'fcpxml' })).toBe('fcpxml')
  expect(containerOf({ ...defaults, audioOnly: true })).toBe('m4a')
  expect(
    containerOf({ ...defaults, audioOnly: true, audioContainer: 'wav' })
  ).toBe('wav')
})

test('every file kind has a share type', () => {
  expect(fileKind('gif').mimeType).toBe('image/gif')
  expect(fileKind('wav').mimeType).toBe('audio/wav')
  expect(fileKind('srt').mimeType).toBe('application/x-subrip')
  expect(fileKind('fcpxml').extension).toBe('fcpxml')
})

test('the base name of an export drops the folder and the extension', () => {
  expect(baseNameOf('file:///cache/exports/Trimo-123.mp4')).toBe('Trimo-123')
  expect(baseNameOf('Trimo-9')).toBe('Trimo-9')
})

test('unsafe characters in a project name become dashes', () => {
  expect(safeFileName('a/b:c', 'Trimo')).toBe('a-b-c')
  expect(safeFileName('   ', 'Trimo')).toBe('Trimo')
})

test('subtitle files carry the captions in each requested format', () => {
  const files = subtitleFiles(captioned, ['srt', 'vtt'], 'Trimo-1')
  expect(files.map((file) => file.name)).toEqual(['Trimo-1.srt', 'Trimo-1.vtt'])
  expect(files[0]?.text).toContain('00:00:01,000 --> 00:00:02,500')
  expect(files[1]?.text.startsWith('WEBVTT')).toBe(true)
})

test('a project without captions has no subtitle files', () => {
  expect(subtitleFiles(plain, ['srt'], 'Trimo-1')).toEqual([])
})

test('the FCPXML file points at the media by file name', () => {
  const file = fcpxmlFile(plain, 'Holiday')
  expect(file.name).toBe('Holiday.fcpxml')
  expect(file.text).toContain('<fcpxml')
  expect(file.text).toContain('holiday.mp4')
})
