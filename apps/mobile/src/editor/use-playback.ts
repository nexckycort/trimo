import { useRef, useState } from 'react'
import {
  cancelAnimation,
  Easing,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { PreviewViewRef } from 'trimo-engine'

const DRIFT_TOLERANCE_US = 60_000

export const usePlayback = (durationUs: number) => {
  const previewRef = useRef<PreviewViewRef>(null)
  const playheadUs = useSharedValue(0)
  const playing = useSharedValue(false)
  const [isPlaying, setIsPlaying] = useState(false)

  const animateTo = (fromUs: number) => {
    playheadUs.value = fromUs
    playheadUs.value = withTiming(durationUs, {
      duration: Math.max(0, (durationUs - fromUs) / 1000),
      easing: Easing.linear,
    })
  }

  const play = async () => {
    if (durationUs === 0) return
    const fromUs = playheadUs.value >= durationUs ? 0 : playheadUs.value
    await previewRef.current?.seek(fromUs)
    playing.value = true
    setIsPlaying(true)
    await previewRef.current?.play()
    animateTo(fromUs)
  }

  const pause = async () => {
    playing.value = false
    setIsPlaying(false)
    cancelAnimation(playheadUs)
    await previewRef.current?.pause()
    const nativeUs = await previewRef.current?.getCurrentTime()
    if (nativeUs !== undefined) playheadUs.value = nativeUs
  }

  return {
    previewRef,
    playheadUs,
    playing,
    isPlaying,
    play,
    pause,
    toggle: () => (playing.value ? pause() : play()),
    seek: (timeUs: number) => previewRef.current?.seek(timeUs),
    setScrubbing: (enabled: boolean) =>
      previewRef.current?.setScrubbing(enabled),
    onTimeUpdate: (timeUs: number) => {
      if (!playing.value) return
      if (Math.abs(timeUs - playheadUs.value) > DRIFT_TOLERANCE_US)
        animateTo(timeUs)
    },
    onEnded: () => {
      playing.value = false
      setIsPlaying(false)
      cancelAnimation(playheadUs)
      playheadUs.value = durationUs
    },
  }
}

export type Playback = ReturnType<typeof usePlayback>
