import { createStore } from '@tanstack/react-store'
import {
  addCaptionCues,
  addCaptions,
  CAPTION_LAYOUTS,
  captionPlacementOf,
  captionSources,
  isLinkedCaption,
  placeCaptions,
  type Project,
  type TextOverlay,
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
import { parseSubtitles } from './subtitle-file'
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

const running: { job: WhisperJob | null } = { job: null }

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

export const rememberCaptionPlacement = (moved: TextOverlay) => {
  if (!isLinkedCaption(moved)) return
  const placement = captionPlacementOf(editorStore.state.history.present)
  if (placement) chooseCaptions({ placement })
}

export const checkModel = async () => {
  if (running.job) return
  const device = captionsStore.state.device ?? (await detectWhisperDevice())
  update({ device, model: 'checking' })
  const reply = await track(runWhisper({ type: 'check', device }))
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
  await track(runWhisper({ type: 'remove', device }))
  update({ model: 'missing' })
}

export const cancelCaptions = () => running.job?.cancel()

export const generateCaptions = async () => {
  const state = captionsStore.state
  if (running.job || !state.device || state.model !== 'ready') return
  const project = editorStore.state.history.present
  const sources = (
    await Promise.all(
      captionSources(project).map(async (source) => {
        const file = await readFile(source.uri)
        return file ? [{ ...source, file }] : []
      })
    )
  ).flat()
  if (sources.length === 0) {
    toast.error(strings.webCaptions.noSources)
    return
  }
  update({ model: 'transcribing', progress: 0 })
  const reply = await track(
    runWhisper(
      {
        type: 'transcribe',
        device: state.device,
        language: state.language,
        sources,
      },
      (progress) => update({ progress })
    )
  )
  update({ model: 'ready' })
  if (reply.type === 'failed')
    toast.error(strings.captions.problems.failed.title, {
      description: strings.captions.problems.failed.description,
    })
  if (reply.type !== 'transcribed') return
  if (reply.segments.length === 0) {
    toast(strings.captions.problems.noSpeech.title, {
      description: strings.captions.problems.noSpeech.description,
    })
    return
  }
  const prefix = crypto.randomUUID()
  insertCaptions(project.id, (current) =>
    addCaptions(
      current,
      reply.segments,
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
  const cues = parseSubtitles(await file.text())
  if (cues.length === 0) {
    toast.error(strings.webCaptions.importFailed)
    return
  }
  const prefix = crypto.randomUUID()
  insertCaptions(project.id, (current) =>
    addCaptionCues(
      current,
      cues,
      captionsStore.state.style,
      (index) => `${prefix}-${index}`
    )
  )
  toast(strings.webCaptions.imported(cues.length))
}

const insertCaptions = (
  projectId: string,
  add: (project: Project) => Project
) => {
  const placement = captionsStore.state.placement
  edit((current) => {
    if (current.id !== projectId) return current
    const added = add(current)
    return placement ? placeCaptions(added, placement) : added
  })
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
