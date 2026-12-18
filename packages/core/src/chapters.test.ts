import { describe, expect, test } from 'bun:test'
import {
  type Chapter,
  chapterProblem,
  chaptersText,
  chapterTimeAt,
  decodeChapters,
  deleteChapter,
  saveChapter,
  encodeChapters,
  formatChapter,
  parseChapterTime,
  youtubeProblem,
} from './chapters.ts'

const chapter = (seconds: number, title = 'Title'): Chapter => ({
  id: String(seconds),
  title,
  timeUs: seconds * 1_000_000,
})
const trio = [
  chapter(25, 'Cierre'),
  chapter(0, 'Comienzo'),
  chapter(11.75, 'Entrada'),
]

describe('chapter timestamps', () => {
  test('accepts mm:ss, hours, and fractional seconds from the time field', () => {
    expect(parseChapterTime(' 02:23.4 ')).toBe(143_400_000)
    expect(parseChapterTime('0:00')).toBe(0)
    expect(parseChapterTime('12:05:07,010')).toBe(43_507_010_000)
    expect(formatChapter(43_507_010_000, 'ms')).toBe('12:05:07.010')
    expect(chapterTimeAt(143_400_791)).toBe(143_400_000)
  })

  test('rejects malformed time, negative, and out of range', () => {
    for (const invalid of [
      'NaN',
      '-2:00',
      '2:60',
      '60:00',
      '3',
      '1:2:3',
      '0:10.0030',
    ])
      expect(parseChapterTime(invalid)).toBe(-1)
    expect(chapterProblem([], chapter(35), 35_000_000)).toBe('outside')
    expect(chapterProblem([], chapter(3), 2_000_000)).toBe('outside')
    expect(chapterProblem([], chapter(0, '   '), 2_000_000)).toBe(
      'nameRequired'
    )
    expect(
      chapterProblem([chapter(2)], { ...chapter(2), id: 'new' }, 3_000_000)
    ).toBe('duplicateTime')
    expect(chapterProblem([chapter(2)], chapter(2), 3_000_000)).toBeNull()
  })
})

describe('chapter sharing', () => {
  test('outputs sorted text with appropriate precision, without mutating draft', () => {
    expect(chaptersText(trio, 'second')).toBe(
      '00:00 Comienzo\n00:11 Entrada\n00:25 Cierre'
    )
    expect(chaptersText(trio, 'ms')).toBe(
      '00:00.000 Comienzo\n00:11.750 Entrada\n00:25.000 Cierre'
    )
    expect(trio[0]?.title).toBe('Cierre')
  })

  test('checks start, count, order-independent spacing and duration of the last chapter', () => {
    expect(youtubeProblem(trio, 35_000_000)).toBeNull()
    expect(youtubeProblem(trio.slice(0, 2), 35_000_000)).toBe('minimum')
    expect(
      youtubeProblem([chapter(5), chapter(15), chapter(25)], 35_000_000)
    ).toBe('first')
    expect(
      youtubeProblem([chapter(0), chapter(9.999), chapter(25)], 35_000_000)
    ).toBe('spacing')
    expect(youtubeProblem(trio, 34_999_999)).toBe('spacing')
    expect(youtubeProblem(trio, 24_500_000)).toBe('outside')
  })
})

describe('chapter storage shape', () => {
  test('round trips separate project metadata in timestamp order', () => {
    expect(
      decodeChapters(encodeChapters(trio))?.map((item) => item.timeUs)
    ).toEqual([0, 11_750_000, 25_000_000])
  })

  test('does not load malformed or unsupported data', () => {
    expect(decodeChapters('{')).toBeNull()
    expect(decodeChapters('{"version":2,"chapters":[]}')).toBeNull()
    expect(decodeChapters(encodeChapters([chapter(-5)]))).toBeNull()
    expect(decodeChapters(encodeChapters([chapter(0, 'A\nB')]))).toBeNull()
  })

  test('rejects duplicate ids or timestamps independently', () => {
    const first = chapter(0)
    expect(
      decodeChapters(encodeChapters([first, { ...chapter(1), id: first.id }]))
    ).toBeNull()
    expect(
      decodeChapters(encodeChapters([first, { ...first, id: 'other' }]))
    ).toBeNull()
  })
})

describe('chapter edits', () => {
  test('inserts and moves chapters in timestamp order by id', () => {
    const first = chapter(1)
    const last = chapter(3)
    const added = saveChapter([first, last], chapter(2))
    expect(added).toEqual([first, chapter(2), last])
    const moved = { ...last, timeUs: 0 }
    expect(saveChapter(added, moved)).toEqual([moved, first, chapter(2)])
    expect(saveChapter(added, chapter(2, 'New'))).toEqual([
      first,
      chapter(2, 'New'),
      last,
    ])
    expect(saveChapter(added, chapter(2))).toBe(added)
  })

  test('deletes by id and preserves the list when absent', () => {
    const chapters = [chapter(1), chapter(2)]
    expect(deleteChapter(chapters, '1')).toEqual([chapter(2)])
    expect(deleteChapter(chapters, '3')).toBe(chapters)
  })
})
