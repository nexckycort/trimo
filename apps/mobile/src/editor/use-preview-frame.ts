import { useLayoutEffect, useRef, useState } from 'react'
import type { HostInstance, LayoutChangeEvent } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { clamp } from './timeline/geometry'

type Size = { width: number; height: number }
type Point = { x: number; y: number }

export const usePreviewFrame = () => {
  const ref = useRef<HostInstance>(null)
  const [frame, setFrame] = useState<Size>({ width: 0, height: 0 })
  const frameSize = useSharedValue(frame)

  useLayoutEffect(() => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    const size = { width: rect.width, height: rect.height }
    frameSize.set(size)
    setFrame(size)
  }, [frameSize])

  const onLayout = (event: LayoutChangeEvent) => {
    const size = {
      width: event.nativeEvent.layout.width,
      height: event.nativeEvent.layout.height,
    }
    frameSize.set(size)
    setFrame((current) =>
      current.width === size.width && current.height === size.height
        ? current
        : size
    )
  }

  return { ref, frame, frameSize, onLayout }
}

export const draggedCenter = (
  grabbed: Point,
  translationX: number,
  translationY: number,
  size: Size
): Point => {
  'worklet'
  if (size.width === 0 || size.height === 0) return grabbed
  return {
    x: clamp(grabbed.x + translationX / size.width, 0, 1),
    y: clamp(grabbed.y + translationY / size.height, 0, 1),
  }
}
