import { DEFAULT_TEXT_LOOP, type TextOverlay } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { File, Paths } from 'expo-file-system'
import { useEffect, useState } from 'react'
import { PixelRatio } from 'react-native'
import { type TextImage, TrimoEngine } from 'trimo-engine'
import { reportError } from '@/lib/nexo'
import { useEditor } from '../editor-store'

const STILL = { kind: 'none', durationUs: 0 } as const

export type ShownTextImage = TextImage & { scale: number }

export const useTextImage = (
  text: TextOverlay,
  frame: { width: number; height: number }
) => {
  const fonts = useEditor((state) => state.history.present.fonts)
  const [image, setImage] = useState<ShownTextImage | null>(null)
  const scale = PixelRatio.get()
  const width = Math.round(frame.width * scale)
  const height = Math.round(frame.height * scale)
  const look = JSON.stringify({
    ...text,
    startUs: 0,
    endUs: 1,
    x: 0.5,
    y: 0.5,
    rotation: 0,
    keyframes: [],
    size: maxTextSize(text),
    spans: text.spans ?? [],
    animIn: STILL,
    animOut: STILL,
    animLoop: DEFAULT_TEXT_LOOP,
    fonts: Object.fromEntries(
      Object.values(fonts ?? {}).map((font) => [font.id, font.uri])
    ),
  })

  useEffect(() => {
    if (width === 0 || height === 0) return undefined
    const file = new File(Paths.cache, `text-${randomUUID()}.png`)
    const rendering = TrimoEngine.renderTextImage(look, width, height, file.uri)
    const current = { stale: false }
    void rendering.then(
      (rendered) => current.stale || setImage({ ...rendered, scale }),
      (error) => {
        if (current.stale) return
        reportError(error, { area: 'text-image' })
        setImage(null)
      }
    )
    const remove = () => file.exists && file.delete()
    return () => {
      current.stale = true
      void rendering.then(remove, remove)
    }
  }, [look, width, height, scale])

  return image
}

export const maxTextSize = (text: TextOverlay) =>
  text.keyframes.length === 0
    ? text.size
    : Math.max(...text.keyframes.map((key) => key.size))
