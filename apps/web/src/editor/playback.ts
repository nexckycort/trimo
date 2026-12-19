import { createStore } from '@tanstack/react-store'
import type { createEngine } from '@trimo/web-engine'
import { closeSource } from './source-monitor'
import type { TimelineController } from './timeline/create-timeline'
import type { KeyAction } from './timeline/keys'
import {
  readPlayheadUs,
  stepFrameUs,
  writePlayheadUs,
} from './timeline/playhead'
import { connectTransport, transport } from './transport'
import { nextShuttleRate, type ShuttleKey } from './transport/shuttle'

type Engine = Pick<
  ReturnType<typeof createEngine>,
  | 'clock'
  | 'play'
  | 'pause'
  | 'seek'
  | 'readTime'
  | 'setMuted'
  | 'onFrame'
  | 'readSpectrum'
>
type TimelineLink = Pick<TimelineController, 'follow' | 'seek' | 'key'>

const SETTLE_FRAMES = 10
const EXPECT_FRAMES = 5
const SYNC_FRAMES = 6

export const playhead = transport.playhead

export const playbackStore = createStore({ playing: false, blocked: false })

const link = {
  engine: null as Engine | null,
  timeline: null as TimelineLink | null,
  durationUs: 0,
  fps: 30,
  rate: 0,
  transportGeneration: 0,
  started: false,
  lastUs: 0,
  expectedUs: null as number | null,
  expectedFrames: 0,
  stableFrames: 0,
  seekUs: null as number | null,
  seekFrame: 0,
  engineSeekUs: null as number | null,
  syncFrames: 0,
  queuedPlay: false,
  watchFrame: 0,
  shuttleFrame: 0,
  shuttleMs: 0,
}
const playheadListeners = new Set<(timeUs: number) => void>()
const settleListeners = new Set<(timeUs: number) => void>()
const frameWaiters = new Set<() => void>()
const noFrameSubscription = () => {}

const isPlaying = () => playbackStore.state.playing

const currentUs = () => link.expectedUs ?? readPlayheadUs(playhead, link.lastUs)

export const playheadUs = currentUs

export const readPlaybackSpectrum = (target: Uint8Array<ArrayBuffer>) => {
  if (link.engine) return link.engine.readSpectrum(target)
  target.fill(0)
  return false
}

export const attachEngine = (engine: Engine) => {
  link.engine = engine
  queueSeek(currentUs())
  return () => {
    stopShuttle()
    stopEngine()
    link.timeline?.follow(null)
    if (link.engine === engine) {
      link.engine = null
      frameWaiters.forEach((cancel) => cancel())
    }
  }
}

export const renderedFrame = (
  timeUs: number | null,
  timeoutMs: number,
  exact = false
) =>
  new Promise<number | null>((resolve) => {
    closeSource()
    const engine = link.engine
    if (!engine) {
      resolve(null)
      return
    }
    let unsubscribe = noFrameSubscription
    let active = true
    let timeout: ReturnType<typeof setTimeout>
    const detached = () => finish(null)
    const finish = (frameTimeUs: number | null) => {
      if (!active) return
      active = false
      clearTimeout(timeout)
      unsubscribe()
      frameWaiters.delete(detached)
      resolve(frameTimeUs)
    }
    const target = Math.round(
      Math.min(Math.max(0, timeUs ?? currentUs()), link.durationUs)
    )
    unsubscribe = engine.onFrame((frame) => {
      if (!exact || frame.timeUs === target) finish(frame.timeUs)
    })
    frameWaiters.add(detached)
    timeout = setTimeout(() => finish(null), timeoutMs)
    seekPlayback(target)
  })

export const attachTimeline = (timeline: TimelineLink) => {
  link.timeline = timeline
  if (isPlaying() && !link.queuedPlay && link.engine)
    timeline.follow(link.engine.clock)
  return () => {
    if (link.timeline === timeline) link.timeline = null
  }
}

export const timelineKey = (action: KeyAction) => link.timeline?.key(action)

export const setPlaybackRange = (durationUs: number, fps: number) => {
  link.durationUs = durationUs
  link.fps = fps
  if (!isPlaying() && currentUs() > durationUs) place(durationUs)
}

export const restorePlayhead = (timeUs: number) => {
  stopShuttle()
  link.expectedUs = null
  if (link.timeline) link.timeline.seek(timeUs)
  else writePlayheadUs(playhead, timeUs)
  queueSeek(timeUs)
  notify(timeUs)
}

export const play = () => {
  closeSource()
  link.transportGeneration++
  const engine = link.engine
  if (!engine || playbackStore.state.blocked || link.durationUs <= 0) return
  stopShuttle()
  flushSeek()
  link.queuedPlay = true
  link.started = currentUs() < link.durationUs
  setPlaying(true)
  startEngine()
  watch()
}

export const pausePlayback = () => {
  link.transportGeneration++
  stopShuttle()
  if (!isPlaying()) return
  stopEngine()
  watch()
}

export const togglePlayback = () => {
  if (isPlaying() || link.rate !== 0) pausePlayback()
  else play()
}

export const blockPlayback = (blocked: boolean) => {
  if (blocked) pausePlayback()
  playbackStore.setState((state) => ({ ...state, blocked }))
}

export const scrubbed = (timeUs: number) => {
  closeSource()
  link.transportGeneration++
  stopShuttle()
  stopEngine()
  link.expectedUs = null
  queueSeek(timeUs)
  notify(timeUs)
  watch()
}

export const seekPlayback = (timeUs: number) => {
  closeSource()
  link.transportGeneration++
  stopShuttle()
  place(timeUs)
}

export const stepFrames = (frames: 1 | -1) =>
  seekPlayback(stepFrameUs(currentUs(), link.fps, frames))

export const seekToEnd = () => seekPlayback(link.durationUs)

export const playbackRate = () => (isPlaying() ? 1 : link.rate)

export const transportGeneration = () => link.transportGeneration

export const shuttle = (key: ShuttleKey) =>
  setPlaybackRate(nextShuttleRate(playbackRate(), key))

export const setPlaybackRate = (rate: number) => {
  if (rate === 0) return pausePlayback()
  if (rate === 1) return play()
  closeSource()
  link.transportGeneration++
  if (playbackStore.state.blocked) return
  stopEngine()
  link.rate = rate
  link.shuttleMs = performance.now()
  if (!link.shuttleFrame)
    link.shuttleFrame = requestAnimationFrame(shuttleFrame)
  watch()
}

export const onPlayhead = (listener: (timeUs: number) => void) => {
  playheadListeners.add(listener)
  listener(currentUs())
  return () => void playheadListeners.delete(listener)
}

export const onSettle = (listener: (timeUs: number) => void) => {
  settleListeners.add(listener)
  return () => void settleListeners.delete(listener)
}

const setPlaying = (playing: boolean) => {
  if (isPlaying() !== playing)
    playbackStore.setState((state) => ({ ...state, playing }))
}

const startEngine = () => {
  const engine = link.engine
  if (!link.queuedPlay || !engine || !engineSynced(engine)) return
  link.queuedPlay = false
  link.engineSeekUs = null
  link.timeline?.follow(engine.clock)
  engine.play()
}

const engineSynced = (engine: Engine) =>
  link.engineSeekUs === null ||
  engine.readTime() === link.engineSeekUs ||
  link.syncFrames > SYNC_FRAMES

const stopEngine = () => {
  if (!isPlaying()) return
  link.queuedPlay = false
  link.engine?.pause()
  setPlaying(false)
}

const place = (timeUs: number) => {
  const us = Math.round(Math.min(Math.max(0, timeUs), link.durationUs))
  stopEngine()
  if (link.timeline) {
    link.timeline.seek(us)
    link.expectedUs = us
    link.expectedFrames = 0
  } else writePlayheadUs(playhead, us)
  queueSeek(us)
  notify(us)
  watch()
}

const queueSeek = (timeUs: number) => {
  link.seekUs = timeUs
  if (link.seekFrame) return
  flushSeek()
  link.seekFrame = requestAnimationFrame(() => {
    link.seekFrame = 0
    flushSeek()
  })
}

const flushSeek = () => {
  if (link.seekUs === null || !link.engine) return
  link.engine.seek(link.seekUs)
  link.engineSeekUs = link.seekUs
  link.syncFrames = 0
  link.seekUs = null
}

const notify = (timeUs: number) => {
  link.lastUs = timeUs
  playheadListeners.forEach((listener) => listener(timeUs))
}

const watch = () => {
  link.stableFrames = 0
  if (!link.watchFrame) link.watchFrame = requestAnimationFrame(watchFrame)
}

const watchFrame = () => {
  link.watchFrame = 0
  if (link.queuedPlay) {
    link.syncFrames++
    startEngine()
  }
  if (
    link.expectedUs !== null &&
    (readPlayheadUs(playhead, -1) === link.expectedUs ||
      ++link.expectedFrames > EXPECT_FRAMES)
  )
    link.expectedUs = null
  const us = currentUs()
  if (isPlaying() && us < link.durationUs) link.started = true
  if (isPlaying() && link.started && us >= link.durationUs) setPlaying(false)
  if (us === link.lastUs) link.stableFrames++
  else {
    link.stableFrames = 0
    notify(us)
  }
  if (isPlaying() || link.rate !== 0 || link.stableFrames < SETTLE_FRAMES) {
    link.watchFrame = requestAnimationFrame(watchFrame)
    return
  }
  settleListeners.forEach((listener) => listener(us))
}

const shuttleFrame = (nowMs: number) => {
  const elapsedMs = Math.max(0, nowMs - link.shuttleMs)
  link.shuttleMs = nowMs
  const us = currentUs() + link.rate * elapsedMs * 1000
  link.shuttleFrame = 0
  place(us)
  if (us <= 0 || us >= link.durationUs) link.rate = 0
  else link.shuttleFrame = requestAnimationFrame(shuttleFrame)
}

const stopShuttle = () => {
  cancelAnimationFrame(link.shuttleFrame)
  link.shuttleFrame = 0
  link.rate = 0
}

connectTransport(pausePlayback, {
  play,
  setMuted: (muted) => link.engine?.setMuted(muted),
  isPlaying,
  readClockUs: () => link.engine?.readTime() ?? currentUs(),
})
