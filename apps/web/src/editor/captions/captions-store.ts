import { createStore } from '@tanstack/react-store'
import {
  addCaptionCues,
  addCaptions,
  CAPTION_LAYOUTS,
  captionPlacementOf,
  captionSources,
  isCaption,
  isLinkedCaption,
  MAX_SUBTITLE_BYTES,
  parseSubtitles,
  placeCaptions,
  type Project,
  sameCaptionSources,
} from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { pickFiles } from '@/media/import-media'
import { readPreference, writePreference } from '@/settings/preferences-storage'
import { readFile } from '@/storage/opfs'
import { edit, editorStore } from '../editor-store'
import {
  type CaptionSettings,
  decodeCaptionSettings,
  defaultCaptionSettings,
} from './caption-settings'
import { recognizeStoredSpeech } from './speech-store'
import {
  detectWhisperDevice,
  runWhisper,
  type WhisperJob,
} from './whisper-client'
import type { WhisperDevice } from './whisper-protocol'

export type ModelStatus =
  | 'checking'
  | 'missing'
  | 'downloading'
  | 'ready'
  | 'transcribing'

type CaptionsState = CaptionSettings & {
  device: WhisperDevice | null
  model: ModelStatus
  progress: number
}

const SETTINGS_KEY = 'trimo.captions'

export const captionsStore = createStore<CaptionsState>({
  ...decodeCaptionSettings(
    readPreference(SETTINGS_KEY),
    defaultCaptionSettings(navigator.language)
  ),
  device: null,
  model: 'checking',
  progress: 0,
})

const running: {
  checking: boolean
  job: WhisperJob | null
  generation: AbortController | null
} = { checking: false, job: null, generation: null }

const update = (patch: Partial<CaptionsState>) =>
  captionsStore.setState((state) => ({ ...state, ...patch }))

export const chooseCaptions = (choice: Partial<CaptionSettings>) => {
  update(choice)
  const state = captionsStore.state
  writePreference(
    SETTINGS_KEY,
    JSON.stringify({
      layout: state.layout,
      style: state.style,
      language: state.language,
      placement: state.placement,
    })
  )
}

export const rememberCaptionPlacement = (id: string) => {
  const project = editorStore.state.history.present
  const moved = project.texts.find((text) => text.id === id)
  if (!moved || !isLinkedCaption(moved)) return
  const placement = captionPlacementOf(project)
  if (placement) chooseCaptions({ placement })
}

export const checkModel = async () => {
  if (running.checking || captionsStore.state.model !== 'checking') return
  running.checking = true
  const device = captionsStore.state.device ?? (await detectWhisperDevice())
  update({ device })
  const reply = await track(runWhisper({ type: 'check', device }))
  running.checking = false
  update({
    model: reply.type === 'checked' && reply.cached ? 'ready' : 'missing',
  })
}

export const downloadModel = async () => {
  const device = captionsStore.state.device
  if (running.job || !device) return
  update({ model: 'downloading', progress: 0 })
  const reply = await track(
    runWhisper({ type: 'download', device }, (progress) => update({ progress }))
  )
  if (reply.type === 'failed') toast.error(strings.webCaptions.downloadFailed)
  update({ model: reply.type === 'downloaded' ? 'ready' : 'missing' })
}

export const removeModel = async () => {
  const device = captionsStore.state.device
  if (running.job || !device) return
  const reply = await track(runWhisper({ type: 'remove', device }))
  if (reply.type === 'failed') toast.error(strings.webCaptions.removeFailed)
  if (reply.type === 'removed') update({ model: 'missing' })
}

export const cancelCaptions = () => {
  running.generation?.abort()
  const model = captionsStore.state.model
  if (model === 'downloading' || model === 'transcribing') running.job?.cancel()
}

export const generateCaptions = async () => {
  const state = captionsStore.state
  if (running.job || !state.device || state.model !== 'ready') return
  const project = editorStore.state.history.present
  const generation = new AbortController()
  running.generation = generation
  update({ model: 'transcribing', progress: 0 })
  try {
    await transcribeProject(project, state, state.device, generation.signal)
  } finally {
    running.generation = null
    update({ model: 'ready' })
  }
}

const transcribeProject = async (
  project: Project,
  state: CaptionSettings,
  device: WhisperDevice,
  signal: AbortSignal
) => {
  const original = captionSources(project)
  const sources = (
    await Promise.all(
      original.map(async (source) => {
        const file = await readFile(source.uri).catch(() => null)
        return file ? [{ ...source, file }] : []
      })
    )
  ).flat()
  if (signal.aborted) return
  if (sources.length !== original.length) {
    toast.error(strings.webCaptions.missingSource)
    return
  }
  if (sources.length === 0) {
    toast.error(strings.webCaptions.noSources)
    return
  }
  const segments = await recognizeStoredSpeech({
    sources,
    device,
    language: state.language,
    listen: async (missing) => {
      if (signal.aborted) return null
      const reply = await track(
        runWhisper(
          {
            type: 'transcribe',
            device,
            language: state.language,
            sources: missing,
          },
          (progress) => update({ progress })
        )
      )
      if (reply.type === 'failed' && !signal.aborted)
        toast.error(strings.captions.problems.failed.title, {
          description: strings.captions.problems.failed.description,
        })
      return reply.type === 'transcribed' ? reply.segments : null
    },
  })
  if (signal.aborted || !segments) return
  if (segments.length === 0) {
    toast(strings.captions.problems.noSpeech.title, {
      description: strings.captions.problems.noSpeech.description,
    })
    return
  }
  const latestSources = captionSources(editorStore.state.history.present)
  if (!sameCaptionSources(original, latestSources)) {
    toast.error(strings.webCaptions.timelineChanged)
    return
  }
  const prefix = crypto.randomUUID()
  insertCaptions(project.id, (current) =>
    addCaptions(
      current,
      segments,
      state.style,
      (index) => `${prefix}-${index}`,
      CAPTION_LAYOUTS[state.layout]
    )
  )
}

export const importSubtitles = async () => {
  const project = editorStore.state.history.present
  const [file] = await pickFiles({
    multiple: false,
    accept: '.srt,.vtt,text/vtt,application/x-subrip',
  })
  if (!file) return
  if (file.size > MAX_SUBTITLE_BYTES) {
    toast.error(strings.captions.fileTooLarge)
    return
  }
  const source = await file.text().catch(() => '')
  if (editorStore.state.history.present.id !== project.id) return
  const cues = parseSubtitles(source)
  const prefix = crypto.randomUUID()
  const added = insertCaptions(project.id, (current) =>
    addCaptionCues(
      current,
      cues,
      captionsStore.state.style,
      (index) => `${prefix}-${index}`
    )
  )
  if (!added) {
    toast.error(strings.captions.importFailed)
    return
  }
  toast(strings.captions.imported(added.texts.filter(isCaption).length))
}

const insertCaptions = (
  projectId: string,
  add: (project: Project) => Project
) => {
  const current = editorStore.state.history.present
  if (current.id !== projectId) return null
  const added = add(current)
  if (added === current) return null
  const placement = captionPlacementOf(current) ?? captionsStore.state.placement
  edit(() => (placement ? placeCaptions(added, placement) : added))
  return added
}

const track = async (job: WhisperJob) => {
  running.job = job
  const reply = await job.result
  running.job = null
  return reply
}

editorStore.subscribe((state) => {
  const id = state.history.present.id
  if (id === watched.projectId) return
  watched.projectId = id
  cancelCaptions()
})

const watched = { projectId: editorStore.state.history.present.id }
