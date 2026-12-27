import { describe, expect, test } from 'bun:test'
import {
  addCaptionCues,
  createProject,
  insertClips,
  parseSubtitles,
} from '@trimo/core'
import { exportBaseName, fcpxmlFile, subtitleFiles } from './export-files'

const captioned = () =>
  addCaptionCues(
    insertClips(
      createProject({ id: 'p', name: 'My: cut?', now: 0 }),
      [
        {
          clipId: 'clip',
          asset: {
            id: 'a',
            kind: 'video',
            uri: 'media/clip one.mp4',
            durationUs: 20_000_000,
            width: 1920,
            height: 1080,
          },
        },
      ],
      0
    ),
    [
      { text: 'Hola mundo', startUs: 1_000_000, endUs: 2_500_000 },
      {
        text: 'Tom & Jerry\nsegunda línea',
        startUs: 3_250_000,
        endUs: 5_000_000,
      },
    ],
    'classic',
    (index) => `caption-${index}`
  )

describe('subtitle files', () => {
  test('SRT and VTT read back as the same captions', async () => {
    const project = captioned()
    const files = subtitleFiles(project, ['srt', 'vtt'], 'My- cut-')
    expect(files.map((file) => file.name)).toEqual([
      'My- cut-.srt',
      'My- cut-.vtt',
    ])
    const cues = await Promise.all(
      files.map(async (file) => parseSubtitles(await file.file.text()))
    )
    const expected = [
      { text: 'Hola mundo', startUs: 1_000_000, endUs: 2_500_000 },
      {
        text: 'Tom & Jerry\nsegunda línea',
        startUs: 3_250_000,
        endUs: 5_000_000,
      },
    ]
    expect(cues[0]).toEqual(expected)
    expect(cues[1]).toEqual(expected)
  })

  test('WebVTT keeps literal angle brackets that SubRip would read as markup', async () => {
    const project = {
      ...captioned(),
      texts: captioned().texts.map((text) => ({ ...text, text: 'a < b > c' })),
    }
    const [vtt] = subtitleFiles(project, ['vtt'], 'x')
    expect(parseSubtitles((await vtt?.file.text()) ?? '')[0]?.text).toBe(
      'a < b > c'
    )
  })

  test('a range shifts the cues and a project without captions gives nothing', async () => {
    const project = captioned()
    const [srt] = subtitleFiles(project, ['srt'], 'x', {
      startUs: 2_000_000,
      endUs: 4_000_000,
    })
    expect(parseSubtitles((await srt?.file.text()) ?? '')).toEqual([
      { text: 'Hola mundo', startUs: 0, endUs: 500_000 },
      {
        text: 'Tom & Jerry\nsegunda línea',
        startUs: 1_250_000,
        endUs: 2_000_000,
      },
    ])
    expect(
      subtitleFiles({ ...project, texts: [] }, ['srt', 'vtt'], 'x')
    ).toEqual([])
    expect(subtitleFiles(project, [], 'x')).toEqual([])
  })
})

test('the FCPXML file is named after the project and names media by file', async () => {
  const project = captioned()
  const file = fcpxmlFile(project, 'My- cut-')
  expect(file.name).toBe('My- cut-.fcpxml')
  expect(file.mime).toBe('application/xml')
  const xml = await file.file.text()
  expect(xml).toContain('name="clip one"')
  expect(xml).toContain('src="Media/clip%20one.mp4"')
})

test('file names drop characters the file systems reject', () => {
  expect(exportBaseName('a/b\\c', 'Untitled')).toBe('a-b-c')
  expect(exportBaseName('  ', 'Untitled')).toBe('Untitled')
})
