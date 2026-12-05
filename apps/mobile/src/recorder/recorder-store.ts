import type { Asset } from '@trimo/core'
import type { CameraView, RecordingProgress } from 'expo-camera'
import { File, Paths } from 'expo-file-system'
import { createRef } from 'react'
import { makeMutable } from 'react-native-reanimated'
import { createStore } from 'zustand/vanilla'
import { importRecording } from '@/lib/media-import'
import { nextTimer } from './recorder-math'
import {
  decodeSettings,
  DEFAULT_SETTINGS,
  encodeSettings,
  type RecorderSettings,
} from './recorder-settings'

export type RecorderStatus =
  | 'idle'
  | 'countdown'
  | 'recording'
  | 'paused'
  | 'saving'

export type RecorderError = 'record' | 'save' | 'camera'

export type RecorderState = {
  settings: RecorderSettings
  status: RecorderStatus
  countdown: number
  torch: boolean
  muted: boolean | null
  ready: boolean
  canPause: boolean
  prompting: boolean
  takes: number
  scriptOpen: boolean
  error: RecorderError
  errorOpen: boolean
}

export const createRecorder = (onRecorded: (asset: Asset) => void) => {
  const camera = createRef<CameraView>()
  const elapsed = makeMutable(0)
  const store = createStore<RecorderState>()(() => ({
    settings: loadSettings(),
    status: 'idle',
    countdown: 0,
    torch: false,
    muted: null,
    ready: false,
    canPause: false,
    prompting: false,
    takes: 0,
    scriptOpen: false,
    error: 'record',
    errorOpen: false,
  }))
  const get = store.getState
  const set = store.setState
  let ticker: ReturnType<typeof setInterval> | undefined

  const unavailable = new Set<RecorderSettings['facing']>()

  const updateSettings = (
    change: (settings: RecorderSettings) => RecorderSettings
  ) => {
    const settings = change(get().settings)
    set({ settings })
    void settingsFile().write(encodeSettings(settings))
  }

  const updatePrompter = (change: Partial<RecorderSettings['prompter']>) =>
    updateSettings((settings) => ({
      ...settings,
      prompter: { ...settings.prompter, ...change },
    }))

  const cancelCountdown = () => {
    clearInterval(ticker)
    if (get().status === 'countdown') set({ status: 'idle', countdown: 0 })
  }

  const start = async () => {
    const view = camera.current
    if (!view) return set({ status: 'idle' })
    elapsed.set(0)
    set((state) => ({
      status: 'recording',
      prompting: true,
      takes: state.takes + 1,
    }))
    const recorded = await view.recordAsync().catch(() => undefined)
    set({ status: 'saving', prompting: false })
    if (!recorded)
      return set({ status: 'idle', error: 'record', errorOpen: true })
    const asset = await importRecording(recorded.uri).catch(
      () => 'failed' as const
    )
    if (asset === 'failed')
      return set({ status: 'idle', error: 'save', errorOpen: true })
    if (!asset) return set({ status: 'idle', error: 'record', errorOpen: true })
    onRecorded(asset)
  }

  const stop = () => {
    const status = get().status
    if (status !== 'recording' && status !== 'paused') return
    set({ prompting: false })
    camera.current?.stopRecording()
  }

  const actions = {
    pressRecord: () => {
      const state = get()
      if (state.status === 'countdown') return cancelCountdown()
      if (state.status === 'recording' || state.status === 'paused')
        return stop()
      if (state.status !== 'idle' || !state.ready) return
      if (state.settings.timer === 0) return void start()
      set({ status: 'countdown', countdown: state.settings.timer })
      ticker = setInterval(() => {
        const left = get().countdown - 1
        if (left > 0) return set({ countdown: left })
        cancelCountdown()
        void start()
      }, 1000)
    },
    togglePause: async () => {
      const status = get().status
      if (status !== 'recording' && status !== 'paused') return
      await camera.current?.toggleRecordingAsync()
      set({
        status: status === 'recording' ? 'paused' : 'recording',
        prompting: status === 'paused',
      })
    },
    interrupt: () => {
      cancelCountdown()
      stop()
    },
    handleBack: () => {
      const status = get().status
      if (status === 'idle') return false
      cancelCountdown()
      stop()
      return true
    },
    flipCamera: () => {
      const facing = otherFacing(get().settings.facing)
      if (unavailable.has(facing)) return
      set({ torch: false })
      updateSettings((settings) => ({ ...settings, facing }))
    },
    toggleTorch: () => set((state) => ({ torch: !state.torch })),
    toggleGrid: () =>
      updateSettings((settings) => ({ ...settings, grid: !settings.grid })),
    cycleTimer: () =>
      updateSettings((settings) => ({
        ...settings,
        timer: nextTimer(settings.timer),
      })),
    toggleQuality: () =>
      updateSettings((settings) => ({
        ...settings,
        quality: settings.quality === '1080p' ? '720p' : '1080p',
      })),
    togglePrompterVisible: () =>
      updatePrompter({ visible: !get().settings.prompter.visible }),
    updatePrompter,
    togglePrompting: () => set((state) => ({ prompting: !state.prompting })),
    setScriptOpen: (scriptOpen: boolean) => set({ scriptOpen }),
    setMuted: (muted: boolean) => set({ muted }),
    dismissError: () => set({ errorOpen: false }),
    onCameraReady: () =>
      set({
        ready: true,
        canPause:
          camera.current?.getSupportedFeatures()
            .toggleRecordingAsyncAvailable ?? false,
      }),
    onMountError: () => {
      const failed = get().settings.facing
      unavailable.add(failed)
      if (unavailable.has(otherFacing(failed)))
        return set({ error: 'camera', errorOpen: true })
      set({ torch: false })
      updateSettings((settings) => ({
        ...settings,
        facing: otherFacing(failed),
      }))
    },
    onRecordingProgress: (progress: RecordingProgress) =>
      elapsed.set(progress.duration),
    dispose: () => clearInterval(ticker),
  }

  return { store, actions, camera, elapsed }
}

export type Recorder = ReturnType<typeof createRecorder>

const settingsFile = () => new File(Paths.document, 'recorder-settings.json')

const loadSettings = () => {
  const file = settingsFile()
  return file.exists ? decodeSettings(file.textSync()) : DEFAULT_SETTINGS
}

const otherFacing = (facing: RecorderSettings['facing']) =>
  facing === 'front' ? 'back' : 'front'
