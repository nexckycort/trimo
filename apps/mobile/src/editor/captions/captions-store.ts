import {
  addCaptions,
  CAPTION_LAYOUTS,
  type CaptionLayout,
  type CaptionPlacement,
  captionPlacementOf,
  type CaptionStyle,
  captionSources,
  isLinkedCaption,
  placeCaptions,
  type Project,
  type TextOverlay,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { File, Paths } from 'expo-file-system'
import { getLocales } from 'expo-localization'
import { makeMutable } from 'react-native-reanimated'
import { type SpeechLocales, TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { useEditor } from '../editor-store'
import {
  type CaptionProblem,
  captionProblemOf,
  defaultLocale,
  type LocaleOption,
  localeOptions,
} from './caption-locales'
import {
  type CaptionSettings,
  DEFAULT_CAPTION_SETTINGS,
  decodeCaptionSettings,
  encodeCaptionSettings,
} from './caption-settings'

type CaptionsState = {
  running: boolean
  layout: CaptionLayout
  style: CaptionStyle
  placement: CaptionPlacement | null
  locale: string | null
  options: LocaleOption[]
  available: boolean
  problem: CaptionProblem | null
  problemOpen: boolean
}

const settingsFile = () => new File(Paths.document, 'caption-settings.json')

const savedSettings = () => {
  const file = settingsFile()
  return file.exists
    ? decodeCaptionSettings(file.textSync())
    : DEFAULT_CAPTION_SETTINGS
}

export const useCaptions = create<CaptionsState>()(() => ({
  running: false,
  ...savedSettings(),
  locale: null,
  options: [],
  available: true,
  problem: null,
  problemOpen: false,
}))

export const captionProgress = makeMutable(0)

export const chooseCaptions = (choice: Partial<CaptionSettings>) => {
  useCaptions.setState(choice)
  const state = useCaptions.getState()
  void settingsFile().write(
    encodeCaptionSettings({
      layout: state.layout,
      style: state.style,
      placement: state.placement,
    })
  )
}

export const rememberCaptionPlacement = (moved: TextOverlay) => {
  if (!isLinkedCaption(moved)) return
  const placement = captionPlacementOf(useEditor.getState().history.present)
  if (placement) chooseCaptions({ placement })
}

export const loadSpeechLocales = async () => {
  const locales = await TrimoEngine.getSpeechLocales().catch(
    (): SpeechLocales => ({ available: false, installed: [], downloadable: [] })
  )
  const deviceTags = getLocales().map((locale) => locale.languageTag)
  const options = localeOptions(locales, deviceTags)
  const current = useCaptions.getState().locale
  useCaptions.setState({
    available: locales.available,
    options,
    locale: options.some((option) => option.tag === current)
      ? current
      : defaultLocale(options, deviceTags),
  })
}

export const generateCaptions = async (
  edit: (change: (project: Project) => Project) => void
) => {
  const state = useCaptions.getState()
  if (state.running || !state.locale) return
  useCaptions.setState({ running: true })
  captionProgress.set(0)
  const subscription = TrimoEngine.addListener('onCaptionProgress', (event) =>
    captionProgress.set(event.progress)
  )
  const problem = await transcribeInto(edit, state.locale, state)
  subscription.remove()
  useCaptions.setState(
    problem
      ? { running: false, problem, problemOpen: true }
      : { running: false }
  )
}

export const cancelCaptions = () => void TrimoEngine.cancelTranscription()

export const downloadSpeechLocale = async (locale: string) => {
  const failed = await TrimoEngine.downloadSpeechLocale(locale).then(
    () => false,
    () => true
  )
  if (failed) useCaptions.setState({ problem: 'failed', problemOpen: true })
  await loadSpeechLocales()
}

const transcribeInto = async (
  edit: (change: (project: Project) => Project) => void,
  locale: string,
  look: CaptionSettings
): Promise<CaptionProblem | null> => {
  const allowed = await TrimoEngine.requestSpeechPermission().catch(() => false)
  if (!allowed) return 'permission'
  const project = useEditor.getState().history.present
  const sources = captionSources(project)
  const result = await TrimoEngine.transcribe(sources, locale).then(
    (segments) => ({ segments, failed: false as const }),
    (error: unknown) => ({
      failed: true as const,
      problem: captionProblemOf(error),
    })
  )
  if (result.failed) return result.problem
  if (result.segments.length === 0) return 'noSpeech'
  const prefix = randomUUID()
  edit((current) => {
    if (current.id !== project.id) return current
    const added = addCaptions(
      current,
      result.segments,
      look.style,
      (index) => `${prefix}-${index}`,
      CAPTION_LAYOUTS[look.layout]
    )
    return look.placement ? placeCaptions(added, look.placement) : added
  })
  return null
}
