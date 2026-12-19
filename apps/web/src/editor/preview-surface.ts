import {
  applyHslLut,
  type Asset,
  toEngineTimeline,
  type Project,
} from '@trimo/core'
import type { createEngine } from '@trimo/web-engine'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { mediaStore } from '@/media/media-store'
import { mediaLoading, previewSources } from '@/media/preview-sources'
import { sourceAsset, sourceTimeline } from '@/media/source-preview'
import { reportError } from '@/nexo/nexo'
import {
  currentSelection,
  edit,
  editorStore,
  liveProject,
} from './editor-store'
import { showUncropped } from './framing/crop-box-math'
import { croppingClipId } from './framing/crop-store'
import { colorPreview } from './look/hsl-preview'
import {
  attachEngine,
  playbackStore,
  playhead,
  setPlaybackRange,
} from './playback'
import { attachSource, closeSource, sourceStore } from './source-monitor'
import { stabilizationStore } from './stabilize/stabilize-store'
import { animatedTextId, settledText } from './text/settled-text'
import { toolStore } from './tools/tool-store'

type Engine = ReturnType<typeof createEngine>

export const previewCanvas = { current: null as HTMLCanvasElement | null }

export const mountPreview = (host: HTMLElement) => {
  const canvas = document.createElement('canvas')
  previewCanvas.current = canvas
  canvas.className = 'block shadow-sm'
  host.append(canvas)
  const state = {
    disposed: false,
    engine: null as Engine | null,
    attached: false,
    detach: () => {},
    detachError: () => {},
    detachSource: () => {},
    source: null as string | null,
    aspect: 16 / 9,
    pixels: { width: 1, height: 1 },
    project: null as Project | null,
    cropping: null as string | null,
    settledId: null as string | null,
    media: mediaStore.state,
    grade: colorPreview.state,
    stabilization: stabilizationStore.state.uris,
  }

  const layout = () => {
    const width = Math.min(host.clientWidth, host.clientHeight * state.aspect)
    canvas.style.width = `${Math.floor(width)}px`
    canvas.style.height = `${Math.floor(width / state.aspect)}px`
  }

  const showSource = (asset: Asset, fps: number) => {
    const media = mediaStore.state
    const engine = state.engine
    if (!engine || !(media.originals[asset.id] || media.missing[asset.id]))
      return
    const opening = state.source !== asset.id
    if (!opening && media === state.media) return
    state.source = asset.id
    state.media = media
    state.project = null
    const timeline = sourceTimeline(asset, fps)
    if (opening) {
      state.detach()
      state.detach = () => {}
      state.attached = false
      state.detachSource()
      state.aspect = timeline.canvas.width / timeline.canvas.height
      layout()
    }
    engine.setTimeline(timeline, previewSources({ [asset.id]: asset }, media))
    if (opening)
      state.detachSource = attachSource(engine, timeline.durationUs, fps)
  }

  const sync = () => {
    const project = liveProject(editorStore.state)
    const asset = sourceAsset(project, sourceStore.state.assetId)
    if (asset) return showSource(asset, project.canvas.fps)
    if (closeSource()) return
    if (state.source !== null) {
      state.source = null
      state.detachSource()
      state.detachSource = () => {}
    }
    const cropping = croppingClipId()
    const settledId = playbackStore.state.playing
      ? null
      : animatedTextId(project, currentSelection(editorStore.state))
    const grade = colorPreview.state
    const media = mediaStore.state
    const stabilization = stabilizationStore.state.uris
    if (
      project === state.project &&
      grade === state.grade &&
      cropping === state.cropping &&
      settledId === state.settledId &&
      media === state.media &&
      stabilization === state.stabilization
    )
      return
    if (project.canvas !== state.project?.canvas) {
      state.aspect = project.canvas.width / project.canvas.height
      layout()
    }
    state.project = project
    state.grade = grade
    state.cropping = cropping
    state.settledId = settledId
    state.media = media
    state.stabilization = stabilization
    const preview = grade && project.clips.includes(grade.clip) ? grade : null
    const graded = preview
      ? applyHslLut(project, preview.clip.id, preview.lut, null)
      : project
    const timeline = toEngineTimeline(
      settledText(showUncropped(graded, cropping), settledId),
      {},
      stabilization
    )
    setPlaybackRange(timeline.durationUs, project.canvas.fps)
    const engine = state.engine
    if (!engine || mediaLoading(project.assets, media)) return
    const sources = previewSources(project.assets, media)
    engine.setTimeline(
      timeline,
      preview ? { ...sources, [preview.lut.uri]: preview.file } : sources
    )
    if (!state.attached) {
      state.attached = true
      state.detach = attachEngine(engine)
    }
  }

  const sizing = new ResizeObserver(layout)
  sizing.observe(host)
  const pixels = new ResizeObserver(([entry]) => {
    const box = entry?.devicePixelContentBoxSize[0]
    if (!box) return
    state.pixels = {
      width: Math.max(1, Math.round(box.inlineSize)),
      height: Math.max(1, Math.round(box.blockSize)),
    }
    state.engine?.resize(state.pixels.width, state.pixels.height)
  })
  pixels.observe(canvas, { box: 'device-pixel-content-box' })
  const subscriptions = [
    editorStore.subscribe(sync),
    mediaStore.subscribe(sync),
    colorPreview.subscribe(sync),
    stabilizationStore.subscribe(sync),
    toolStore.subscribe(sync),
    playbackStore.subscribe(sync),
    sourceStore.subscribe(sync),
  ]
  sync()

  void import('@trimo/web-engine').then(({ createEngine }) => {
    if (state.disposed) return
    canvas.width = state.pixels.width
    canvas.height = state.pixels.height
    const engine = createEngine(
      canvas,
      import.meta.env.VITE_EDITOR_BENCH === 'true'
        ? {
            onAudio: (audio) =>
              Object.assign(window, { trimoAudio: audio.context }),
          }
        : {}
    )
    state.detachError = engine.onError((error) => {
      reportError(error, { area: 'engine-preview' })
      toast.error(strings.web.engineFailed, {
        description: error.message,
        id: 'engine-error',
      })
    })
    state.engine = engine
    state.project = null
    sync()
    if (import.meta.env.VITE_EDITOR_BENCH === 'true')
      Object.assign(window, {
        trimoEngine: engine,
        trimoEditorStore: editorStore,
        trimoEdit: edit,
        trimoPlayhead: playhead,
        trimoPlayback: playbackStore,
      })
  })

  return () => {
    state.disposed = true
    state.detachError()
    state.detach()
    state.detachSource()
    void state.engine?.dispose()
    subscriptions.forEach((subscription) => subscription.unsubscribe())
    closeSource()
    sizing.disconnect()
    pixels.disconnect()
    if (previewCanvas.current === canvas) previewCanvas.current = null
    canvas.remove()
  }
}
