import { useAnimatedReaction, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets'
import type { Playback } from '../use-playback'

export const useScrubSeek = (playback: Playback) => {
  const playheadUs = playback.playheadUs
  const playing = playback.playing
  const seeking = useSharedValue(false)
  const seekedUs = useSharedValue(-1)

  const seekThenCatchUp = (timeUs: number) => {
    void Promise.resolve(playback.seek(timeUs)).finally(() =>
      scheduleOnUI(seekLatest)
    )
  }

  const seekLatest = () => {
    'worklet'
    const timeUs = Math.round(playheadUs.get())
    if (playing.get() || timeUs === seekedUs.get()) {
      seeking.set(false)
      return
    }
    seeking.set(true)
    seekedUs.set(timeUs)
    scheduleOnRN(seekThenCatchUp, timeUs)
  }

  useAnimatedReaction(
    () => playheadUs.get(),
    () => {
      if (!seeking.get()) seekLatest()
    }
  )
}
