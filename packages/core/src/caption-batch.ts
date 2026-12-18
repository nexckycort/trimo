import { captionsInOrder, isCaption } from './captions.ts'
import type { Project } from './project.ts'
import { remapSpans } from './text-spans.ts'
import { clamp, projectEndUs } from './timeline.ts'

export type CaptionSearch = {
  find: string
  replacement: string
  wholeWord: boolean
  matchCase: boolean
}

type Replacement = {
  id: string
  startUs: number
  before: string
  after: string
}

const word = '[\\p{L}\\p{M}\\p{N}\\p{Pc}]'
const startsWithWord = new RegExp(`^${word}`, 'u')
const endsWithWord = new RegExp(`${word}$`, 'u')

export const captionReplacements = (
  project: Project,
  search: CaptionSearch
) => {
  const changes: Replacement[] = []
  if (search.find === '') return { changes, skipped: 0 }
  const literal = search.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const left =
    search.wholeWord && startsWithWord.test(search.find) ? `(?<!${word})` : ''
  const right =
    search.wholeWord && endsWithWord.test(search.find) ? `(?!${word})` : ''
  const pattern = new RegExp(
    `${left}${literal}${right}`,
    search.matchCase ? 'gu' : 'gui'
  )
  const skipped = captionsInOrder(project).reduce((count, cue) => {
    const after = cue.text.replace(pattern, () => search.replacement)
    if (after === cue.text) return count
    if (!after.trim()) return count + 1
    changes.push({ id: cue.id, startUs: cue.startUs, before: cue.text, after })
    return count
  }, 0)
  return { changes, skipped }
}

export const replaceCaptionText = (
  project: Project,
  search: CaptionSearch
): Project => {
  const { changes } = captionReplacements(project, search)
  if (changes.length === 0) return project
  const byId = new Map(changes.map((change) => [change.id, change.after]))
  const texts = project.texts.map((cue) => {
    const text = byId.get(cue.id)
    if (text === undefined || !isCaption(cue)) return cue
    return {
      ...cue,
      text,
      ...(cue.spans?.length
        ? { spans: remapSpans(cue.text, text, cue.spans) }
        : {}),
    }
  })
  return { ...project, texts }
}

export const captionShiftRangeUs = (project: Project) => {
  const bounds = project.texts.reduce(
    (range, cue) => {
      if (isCaption(cue)) {
        range.firstUs = Math.min(range.firstUs, cue.startUs)
        range.lastUs = Math.max(range.lastUs, cue.endUs)
      }
      return range
    },
    { firstUs: Infinity, lastUs: 0 }
  )
  if (bounds.firstUs === Infinity) return null
  return {
    minUs: -bounds.firstUs,
    maxUs: Math.max(0, projectEndUs(project) - bounds.lastUs),
  }
}

export const shiftCaptions = (project: Project, offsetUs: number): Project => {
  if (!Number.isFinite(offsetUs)) return project
  const range = captionShiftRangeUs(project)
  if (!range) return project
  const shiftUs = clamp(Math.round(offsetUs), range.minUs, range.maxUs)
  if (shiftUs === 0) return project
  return {
    ...project,
    texts: project.texts.map((cue) =>
      isCaption(cue)
        ? { ...cue, startUs: cue.startUs + shiftUs, endUs: cue.endUs + shiftUs }
        : cue
    ),
  }
}
