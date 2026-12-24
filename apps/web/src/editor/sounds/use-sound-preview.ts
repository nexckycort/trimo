import type { SoundEffectId } from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { pausePlayback } from '../playback'
import { soundUrl } from './sounds'

export const useSoundPreview = () => {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playingId, setPlayingId] = useState<SoundEffectId | null>(null)

  useEffect(() => () => audio.current?.pause(), [])

  return {
    playingId,
    stop: () => {
      audio.current?.pause()
      setPlayingId(null)
    },
    play: (id: SoundEffectId) => {
      pausePlayback()
      audio.current?.pause()
      const player = new Audio(soundUrl(id))
      audio.current = player
      player.addEventListener('ended', () => setPlayingId(null))
      setPlayingId(id)
      player.play().catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setPlayingId(null)
        toast.error(strings.sounds.failed)
      })
    },
  }
}
