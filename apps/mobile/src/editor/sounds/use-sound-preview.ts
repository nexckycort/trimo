import type { SoundEffect, SoundEffectId } from '@trimo/core'
import { useAudioPlayer } from 'expo-audio'
import { useCallback, useEffect, useState } from 'react'
import { useTool } from '../tools/tool-context'
import { SOUND_FILES } from './sound-files'

export const useSoundPreview = () => {
  const { pause } = useTool()
  const player = useAudioPlayer(null)
  const [playingId, setPlayingId] = useState<SoundEffectId | null>(null)

  useEffect(() => {
    const subscription = player.addListener(
      'playbackStatusUpdate',
      (status) => {
        if (status.didJustFinish) setPlayingId(null)
      }
    )
    return () => subscription.remove()
  }, [player])

  const stop = useCallback(() => {
    player.pause()
    setPlayingId(null)
  }, [player])

  const play = useCallback(
    async (sound: SoundEffect) => {
      await pause()
      player.replace(SOUND_FILES[sound.id])
      player.play()
      setPlayingId(sound.id)
    },
    [pause, player]
  )

  return { playingId, play, stop }
}
