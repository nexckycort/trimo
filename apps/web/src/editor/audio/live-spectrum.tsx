import { useSelector } from '@tanstack/react-store'
import { useEffect, useRef } from 'react'
import { strings } from '@/i18n/strings'
import { playbackStore, readPlaybackSpectrum } from '../playback'

export function LiveSpectrum() {
  const ref = useRef<HTMLCanvasElement>(null)
  const playing = useSelector(playbackStore, (state) => state.playing)
  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return undefined
    if (!playing) {
      context.clearRect(0, 0, canvas.width, canvas.height)
      return undefined
    }
    const bins = new Uint8Array(128)
    const draw = () => {
      context.clearRect(0, 0, canvas.width, canvas.height)
      if (canvas.clientWidth === 0) return
      readPlaybackSpectrum(bins)
      context.fillStyle = getComputedStyle(canvas).color
      for (let i = 0; i < 16; i++) {
        let max = 0
        for (let j = i * 8; j < (i + 1) * 8; j++)
          max = Math.max(max, bins[j] ?? 0)
        const height = Math.round((max * canvas.height) / 255)
        context.fillRect(i * 5, canvas.height - height, 3, height)
      }
    }
    let timer: number | undefined
    const syncVisibility = () => {
      window.clearInterval(timer)
      if (document.hidden) return
      draw()
      timer = window.setInterval(draw, 67)
    }
    syncVisibility()
    document.addEventListener('visibilitychange', syncVisibility)
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility)
      window.clearInterval(timer)
    }
  }, [playing])
  return (
    <canvas
      ref={ref}
      width={80}
      height={20}
      className='hidden shrink-0 text-muted-foreground sm:block'
      role='img'
      aria-label={strings.web.spectrum}
    />
  )
}
