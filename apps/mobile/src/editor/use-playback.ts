import { type RefObject, useEffect, useRef, useState } from 'react'
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  type SharedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import {
  type PreviewViewRef,
  type TimeUpdateEvent,
  TrimoEngine,
} from 'trimo-engine'
import { holdBackgroundWork } from '@/lib/job-queue'

export type PlaybackRange = { fromUs: number; toUs: number; restUs?: number }

const DRIFT_TOLERANCE_US = 60_000
const STARTED_US = 10_000
const START_SLACK_US = 100_000

export const usePlayback = (
  previewRef: RefObject<PreviewViewRef | null>,
  durationUs: number,
  {
    playheadUs,
    playing,
    onRest,
  }: {
    playheadUs: SharedValue<number>
    playing: SharedValue<boolean>
    onRest: () => void
  }
) => {
  const duration = useRef(durationUs)
  const shownUs = useSharedValue(-1)
  const pausing = useSharedValue(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const starting = useRef<{ fromUs: number; at: number } | null>(null)
  const range = useRef<PlaybackRange | null>(null)

  useEffect(() => {
    duration.current = durationUs
    if (!playing.get() && playheadUs.get() > durationUs)
      playheadUs.set(durationUs)
  }, [durationUs, playheadUs, playing])

  const [playOwner] = useState(() => Symbol())
  const [scrubOwner] = useState(() => Symbol())

  useEffect(() => {
    holdBackgroundWork(isPlaying, playOwner)
    return () => holdBackgroundWork(false, playOwner)
  }, [isPlaying, playOwner])

  useEffect(() => () => holdBackgroundWork(false, scrubOwner), [scrubOwner])

  const animateTo = (fromUs: number) => {
    const toUs = duration.current
    playheadUs.set(fromUs)
    playheadUs.set(
      withTiming(toUs, {
        duration: Math.max(0, (toUs - fromUs) / 1000),
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      })
    )
  }

  const start = async (fromUs: number) => {
    if (duration.current === 0) return
    TrimoEngine.traceBegin('play-tap')
    await previewRef.current?.seek(fromUs)
    playing.set(true)
    setIsPlaying(true)
    playheadUs.set(fromUs)
    starting.current = { fromUs, at: performance.now() }
    await previewRef.current?.play()
    TrimoEngine.traceEnd('play-tap')
  }

  const play = () => {
    range.current = null
    const fromUs = playheadUs.get()
    return start(fromUs >= duration.current ? 0 : fromUs)
  }

  const pause = async () => {
    range.current = null
    const wasPlaying = playing.get()
    pausing.set(true)
    playing.set(false)
    setIsPlaying(false)
    cancelAnimation(playheadUs)
    await previewRef.current?.pause()
    const nativeUs = wasPlaying
      ? await previewRef.current?.getCurrentTime()
      : undefined
    if (nativeUs !== undefined) {
      shownUs.set(Math.round(nativeUs))
      playheadUs.set(nativeUs)
    }
    pausing.set(false)
    onRest()
  }

  const playRange = async (next: PlaybackRange) => {
    await pause()
    range.current = next
    await start(next.fromUs)
  }

  const finishRange = async ({ restUs }: PlaybackRange) => {
    await pause()
    if (restUs !== undefined) playheadUs.set(restUs)
  }

  const playback = {
    playheadUs,
    playing,
    shownUs,
    pausing,
    play,
    playRange,
    pause,
    toggle: () => (playing.get() ? pause() : play()),
    seek: (timeUs: number) =>
      previewRef.current?.seek(Math.min(timeUs, duration.current)),
    jump: (timeUs: number) =>
      playheadUs.set(Math.min(timeUs, duration.current)),
    setScrubbing: (enabled: boolean) => {
      holdBackgroundWork(enabled, scrubOwner)
      if (!enabled) onRest()
      return previewRef.current?.setScrubbing(enabled)
    },
    onTimeUpdate: (event: TimeUpdateEvent) => {
      if (!playing.get()) return
      const timeUs = event.timeUs
      if (event.advancing === false) {
        cancelAnimation(playheadUs)
        playheadUs.set(timeUs)
        starting.current = { fromUs: timeUs, at: performance.now() }
        return
      }
      if (starting.current) {
        const playedUs = timeUs - starting.current.fromUs
        const elapsedUs = (performance.now() - starting.current.at) * 1000
        if (playedUs < STARTED_US || playedUs > elapsedUs + START_SLACK_US)
          return
        starting.current = null
        animateTo(timeUs)
      }
      if (range.current && timeUs >= range.current.toUs) {
        void finishRange(range.current)
        return
      }
      if (Math.abs(timeUs - playheadUs.get()) > DRIFT_TOLERANCE_US)
        animateTo(timeUs)
    },
    onInterrupted: () => {
      if (playing.get()) void pause()
    },
    onEnded: () => {
      const restUs = range.current?.restUs
      range.current = null
      void previewRef.current?.pause()
      playing.set(false)
      setIsPlaying(false)
      cancelAnimation(playheadUs)
      playheadUs.set(restUs ?? duration.current)
      onRest()
    },
  }

  return { playback, isPlaying }
}

export type Playback = ReturnType<typeof usePlayback>['playback']
