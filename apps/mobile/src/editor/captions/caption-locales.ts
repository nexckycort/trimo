import type { SpeechLocales } from 'trimo-engine'

export type LocaleOption = { tag: string; installed: boolean }

export type CaptionProblem =
  | 'permission'
  | 'language'
  | 'unavailable'
  | 'noSpeech'
  | 'failed'

export const localeOptions = (
  locales: SpeechLocales,
  deviceTags: readonly string[]
): LocaleOption[] => {
  const installed = unique(locales.installed.map(bcp47))
  const installedSet = new Set(installed)
  const downloadable = unique(locales.downloadable.map(bcp47)).filter(
    (tag) => !installedSet.has(tag)
  )
  if (installed.length + downloadable.length === 0)
    return unique([...deviceTags.map(bcp47), ...FALLBACK_TAGS]).map((tag) => ({
      tag,
      installed: true,
    }))
  const rank = (tag: string) => {
    const index = deviceTags.findIndex(
      (device) => language(device) === language(tag)
    )
    return index === -1 ? deviceTags.length : index
  }
  const byPreference = (a: string, b: string) =>
    rank(a) - rank(b) || a.localeCompare(b)
  return [
    ...installed.sort(byPreference).map((tag) => ({ tag, installed: true })),
    ...downloadable
      .sort(byPreference)
      .map((tag) => ({ tag, installed: false })),
  ]
}

export const defaultLocale = (
  options: readonly LocaleOption[],
  deviceTags: readonly string[]
) =>
  deviceTags
    .map(bcp47)
    .flatMap((device) => [
      options.find((option) => option.tag === device),
      options.find((option) => language(option.tag) === language(device)),
    ])
    .find((option) => option !== undefined)?.tag ??
  options[0]?.tag ??
  null

export const localeLabel = (
  tag: string,
  names: Readonly<Record<string, string>>
) => {
  const region = tag.split('-').slice(1).at(-1)
  const name = names[language(tag)] ?? language(tag)
  return region ? `${name} (${region})` : name
}

export const captionProblemOf = (error: unknown): CaptionProblem | null => {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? error.code
      : null
  if (code === 'ERR_CAPTIONS_CANCELLED') return null
  if (code === 'ERR_CAPTIONS_PERMISSION') return 'permission'
  if (code === 'ERR_CAPTIONS_LANGUAGE') return 'language'
  if (code === 'ERR_CAPTIONS_UNAVAILABLE') return 'unavailable'
  return 'failed'
}

const FALLBACK_TAGS = ['es-ES', 'en-US']

const bcp47 = (tag: string) => tag.replaceAll('_', '-')

const language = (tag: string) => bcp47(tag).split('-')[0]!.toLowerCase()

const unique = (tags: readonly string[]) => [...new Set(tags)]
