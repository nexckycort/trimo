import { createStore } from '@tanstack/react-store'
import type { createEngine } from '@trimo/web-engine'
import { stepFrameUs } from './timeline/playhead'

type Engine = Pick<
  ReturnType<typeof createEngine>,
  'play' | 'pause' | 'seek' | 'onTime'
>

export const sourceStore = createStore({
  assetId: null as string | null,
  playing: false,
})

const link = {
  engine: null as Engine | null,
  durationUs: 0,
  fps: 30,
  timeUs: 0,
  started: false,
  seekUs: null as number | null,
  seekFrame: 0,
}
const listeners = new Set<(timeUs: number) => void>()

export const toggleSource = (assetId: string) =>
  sourceStore.setState((state) => ({
    assetId: state.assetId === assetId ? null : assetId,
    playing: false,
  }))

export const closeSource = () => {
  if (sourceStore.state.assetId === null) return false
  sourceStore.setState(() => ({ assetId: null, playing: false }))
  return true
}

export const attachSource = (
  engine: Engine,
  durationUs: number,
  fps: number
) => {
  link.engine = engine
  link.durationUs = durationUs
  link.fps = fps
  link.seekUs = null
  engine.seek(0)
  notify(0)
  const stopClock = engine.onTime((timeUs) => {
    if (!sourceStore.state.playing) return
    if (timeUs < durationUs) link.started = true
    if (!link.started) return
    notify(Math.min(timeUs, durationUs))
    if (timeUs < durationUs) return
    engine.pause()
    setPlaying(false)
  })
  return () => {
    stopClock()
    cancelAnimationFrame(link.seekFrame)
    link.seekFrame = 0
    engine.pause()
    if (link.engine === engine) link.engine = null
  }
}

export const toggleSourcePlayback = () => {
  const engine = link.engine
  if (!engine) return
  if (sourceStore.state.playing) {
    engine.pause()
    setPlaying(false)
    return
  }
  if (link.durationUs <= 0) return
  if (link.timeUs >= link.durationUs) {
    link.seekUs = 0
    notify(0)
  }
  flushSeek()
  link.started = false
  engine.play()
  setPlaying(true)
}

export const seekSource = (timeUs: number) => {
  const engine = link.engine
  if (!engine) return
  if (sourceStore.state.playing) {
    engine.pause()
    setPlaying(false)
  }
  link.seekUs = Math.round(Math.min(Math.max(0, timeUs), link.durationUs))
  notify(link.seekUs)
  if (link.seekFrame) return
  flushSeek()
  link.seekFrame = requestAnimationFrame(() => {
    link.seekFrame = 0
    flushSeek()
  })
}

export const stepSource = (frames: 1 | -1) =>
  seekSource(stepFrameUs(link.timeUs, link.fps, frames))

export const seekSourceEnd = () => seekSource(link.durationUs)

export const onSourceTime = (listener: (timeUs: number) => void) => {
  listeners.add(listener)
  listener(link.timeUs)
  return () => void listeners.delete(listener)
}

const setPlaying = (playing: boolean) =>
  sourceStore.setState((state) => ({ ...state, playing }))

const flushSeek = () => {
  if (link.seekUs === null || !link.engine) return
  link.engine.seek(link.seekUs)
  link.seekUs = null
}

const notify = (timeUs: number) => {
  link.timeUs = timeUs
  listeners.forEach((listener) => listener(timeUs))
}
