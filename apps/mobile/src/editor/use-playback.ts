import { type RefObject, useState } from 'react'
import {
  cancelAnimation,
  Easing,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { PreviewViewRef } from 'trimo-engine'

const DRIFT_TOLERANCE_US = 60_000

export const usePlayback = (
  previewRef: RefObject<PreviewViewRef | null>,
  durationUs: number
) => {
  const playheadUs = useSharedValue(0)
  const playing = useSharedValue(false)
  const [isPlaying, setIsPlaying] = useState(false)

  const animateTo = (fromUs: number) => {
    playheadUs.set(fromUs)
    playheadUs.set(
      withTiming(durationUs, {
        duration: Math.max(0, (durationUs - fromUs) / 1000),
        easing: Easing.linear,
      })
    )
  }

  const play = async () => {
    if (durationUs === 0) return
    const fromUs = playheadUs.get() >= durationUs ? 0 : playheadUs.get()
    await previewRef.current?.seek(fromUs)
    playing.set(true)
    setIsPlaying(true)
    await previewRef.current?.play()
    animateTo(fromUs)
  }

  const pause = async () => {
    playing.set(false)
    setIsPlaying(false)
    cancelAnimation(playheadUs)
    await previewRef.current?.pause()
    const nativeUs = await previewRef.current?.getCurrentTime()
    if (nativeUs !== undefined) playheadUs.set(nativeUs)
  }

  return {
    playheadUs,
    playing,
    isPlaying,
    play,
    pause,
    toggle: () => (playing.get() ? pause() : play()),
    seek: (timeUs: number) => previewRef.current?.seek(timeUs),
    setScrubbing: (enabled: boolean) =>
      previewRef.current?.setScrubbing(enabled),
    onTimeUpdate: (timeUs: number) => {
      if (!playing.get()) return
      if (Math.abs(timeUs - playheadUs.get()) > DRIFT_TOLERANCE_US)
        animateTo(timeUs)
    },
    onEnded: () => {
      playing.set(false)
      setIsPlaying(false)
      cancelAnimation(playheadUs)
      playheadUs.set(durationUs)
    },
  }
}

export type Playback = ReturnType<typeof usePlayback>
