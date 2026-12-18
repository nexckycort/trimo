import { Option, Schema } from 'effect'

export const MAX_CHAPTERS = 200
export const MAX_CHAPTER_TITLE = 100
const SECOND_US = 1_000_000
const MIN_YOUTUBE_US = 10 * SECOND_US

const ChapterSchema = Schema.Struct({
  id: Schema.String,
  timeUs: Schema.Int.check(
    Schema.isGreaterThanOrEqualTo(0),
    Schema.isMultipleOf(1000)
  ),
  title: Schema.String.check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_CHAPTER_TITLE)
  ),
})
const ChaptersFile = Schema.Struct({
  version: Schema.Literal(1),
  chapters: Schema.Array(ChapterSchema).check(Schema.isMaxLength(MAX_CHAPTERS)),
})

export type Chapter = typeof ChapterSchema.Type
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(ChaptersFile))

export const normalizeTitle = (title: string) =>
  title.replace(/\s+/gu, ' ').trim()

export const decodeChapters = (json: string): readonly Chapter[] | null => {
  const decoded = decode(json)
  if (Option.isNone(decoded)) return null
  const chapters = decoded.value.chapters
  if (
    new Set(chapters.map((chapter) => chapter.id)).size !== chapters.length ||
    new Set(chapters.map((chapter) => chapter.timeUs)).size !==
      chapters.length ||
    chapters.some((chapter) => normalizeTitle(chapter.title) !== chapter.title)
  )
    return null
  return sortedChapters(chapters)
}

export const encodeChapters = (chapters: readonly Chapter[]) =>
  JSON.stringify({ version: 1, chapters })

const sortedChapters = (chapters: readonly Chapter[]) =>
  [...chapters].sort((a, b) => a.timeUs - b.timeUs)

export const saveChapter = (
  chapters: readonly Chapter[],
  chapter: Chapter
): readonly Chapter[] => {
  const current = chapters.find((item) => item.id === chapter.id)
  if (current?.timeUs === chapter.timeUs && current.title === chapter.title)
    return chapters
  return sortedChapters([...deleteChapter(chapters, chapter.id), chapter])
}

export const deleteChapter = (chapters: readonly Chapter[], id: string) => {
  const next = chapters.filter((chapter) => chapter.id !== id)
  return next.length === chapters.length ? chapters : next
}

export const insideVideo = (timeUs: number, endUs: number) =>
  Number.isSafeInteger(timeUs) && timeUs >= 0 && timeUs < endUs

export const chapterProblem = (
  chapters: readonly Chapter[],
  chapter: Chapter,
  endUs: number
) => {
  if (!normalizeTitle(chapter.title)) return 'nameRequired'
  if (!insideVideo(chapter.timeUs, endUs)) return 'outside'
  if (
    chapters.some(
      (other) => other.id !== chapter.id && other.timeUs === chapter.timeUs
    )
  )
    return 'duplicateTime'
  return null
}

const wholeSeconds = (timeUs: number) => Math.floor(timeUs / SECOND_US)
const pad = (value: number) => String(value).padStart(2, '0')

export const formatChapter = (timeUs: number, precision: 'second' | 'ms') => {
  const seconds = wholeSeconds(timeUs)
  const hours = Math.floor(seconds / 3600)
  const base =
    (hours === 0 ? '' : `${hours}:`) +
    `${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`
  const ms = Math.floor((timeUs % SECOND_US) / 1000)
  return precision === 'second'
    ? base
    : base + '.' + String(ms).padStart(3, '0')
}

export const parseChapterTime = (value: string): number => {
  const match = /^(?:(\d{1,6}):)?(\d{1,2}):([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(
    value.trim()
  )
  if (!match) return -1
  const minutes = Number(match[2])
  if (minutes >= 60) return -1
  const result =
    (Number(match[1] ?? 0) * 3600 + minutes * 60 + Number(match[3])) *
      SECOND_US +
    Number((match[4] ?? '').padEnd(3, '0')) * 1000
  return Number.isSafeInteger(result) ? result : -1
}

export const chapterTimeAt = (timeUs: number) =>
  Math.max(0, Math.floor(timeUs / 1000) * 1000)

export const youtubeProblem = (chapters: readonly Chapter[], endUs: number) => {
  if (chapters.some((chapter) => !insideVideo(chapter.timeUs, endUs)))
    return 'outside'
  if (chapters.length < 3) return 'minimum'
  const sorted = sortedChapters(chapters)
  if (sorted[0]?.timeUs !== 0) return 'first'
  if (
    sorted.some((chapter, index) => {
      const next = sorted[index + 1]?.timeUs ?? endUs
      return next - chapter.timeUs < MIN_YOUTUBE_US
    })
  )
    return 'spacing'
  return null
}

export const chaptersText = (
  chapters: readonly Chapter[],
  precision: 'second' | 'ms'
) =>
  sortedChapters(chapters)
    .map(
      (chapter) =>
        `${formatChapter(chapter.timeUs, precision)} ${chapter.title}`
    )
    .join('\n')
