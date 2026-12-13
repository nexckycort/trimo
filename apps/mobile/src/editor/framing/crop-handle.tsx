import { type Crop, NO_CROP, setClipCrop } from '@trimo/core'
import { media } from '@trimo/theme'
import { useEffect } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useShallow } from 'zustand/react/shallow'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { useSelectedClip } from '../tools/tool-context'
import { usePreviewFrame } from '../use-preview-frame'
import { useCropRatio, useCroppingClipId } from './crop-store'
import {
  type CropGrab,
  cropAspect,
  cropGrabAt,
  dragCrop,
  fitBox,
} from './framing-math'

type Size = { width: number; height: number }

type Window = {
  width: number
  height: number
  x0: number
  y0: number
  x1: number
  y1: number
}

type Rect = { x: number; y: number; width: number; height: number }

const GRAB_SLOP = 24
const LINE = 1.5
const CORNER = 18
const CORNER_LINE = 4

const dimAbove = (window: Window): Rect => {
  'worklet'
  return { x: 0, y: 0, width: window.width, height: window.y0 }
}

const dimBelow = (window: Window): Rect => {
  'worklet'
  return {
    x: 0,
    y: window.y1,
    width: window.width,
    height: window.height - window.y1,
  }
}

const dimLeft = (window: Window): Rect => {
  'worklet'
  return { x: 0, y: window.y0, width: window.x0, height: window.y1 - window.y0 }
}

const dimRight = (window: Window): Rect => {
  'worklet'
  return {
    x: window.x1,
    y: window.y0,
    width: window.width - window.x1,
    height: window.y1 - window.y0,
  }
}

const lineTop = (window: Window): Rect => {
  'worklet'
  return {
    x: window.x0,
    y: window.y0,
    width: window.x1 - window.x0,
    height: LINE,
  }
}

const lineBottom = (window: Window): Rect => {
  'worklet'
  return {
    x: window.x0,
    y: window.y1 - LINE,
    width: window.x1 - window.x0,
    height: LINE,
  }
}

const lineLeft = (window: Window): Rect => {
  'worklet'
  return {
    x: window.x0,
    y: window.y0,
    width: LINE,
    height: window.y1 - window.y0,
  }
}

const lineRight = (window: Window): Rect => {
  'worklet'
  return {
    x: window.x1 - LINE,
    y: window.y0,
    width: LINE,
    height: window.y1 - window.y0,
  }
}

const topLeft = (window: Window) => {
  'worklet'
  return { x: window.x0, y: window.y0 }
}

const topRight = (window: Window) => {
  'worklet'
  return { x: window.x1 - CORNER, y: window.y0 }
}

const bottomLeft = (window: Window) => {
  'worklet'
  return { x: window.x0, y: window.y1 - CORNER }
}

const bottomRight = (window: Window) => {
  'worklet'
  return { x: window.x1 - CORNER, y: window.y1 - CORNER }
}

export function CropHandle() {
  const clip = useSelectedClip()
  const croppingClipId = useCroppingClipId()
  const source = useEditor(
    useShallow((state) => {
      const asset = clip && state.history.present.assets[clip.assetId]
      return { width: asset?.width ?? 0, height: asset?.height ?? 0 }
    })
  )
  const ratio = useCropRatio(clip?.id)
  const edit = useEditor((state) => state.edit)
  const liveCrop = useEditor(
    (state) =>
      (state.draft ?? state.history.present).clips.find(
        (candidate) => candidate.id === state.selectedClipId
      )?.crop
  )
  if (!clip || !liveCrop || croppingClipId !== clip.id || source.width === 0)
    return null
  return (
    <CropFrame
      key={clip.id}
      crop={liveCrop}
      source={source}
      aspect={cropAspect(ratio, source)}
      onCrop={(crop) => edit((current) => setClipCrop(current, clip.id, crop))}
    />
  )
}

function CropFrame({
  crop,
  source,
  aspect,
  onCrop,
}: {
  crop: Crop
  source: Size
  aspect: number | null
  onCrop: (crop: Crop) => void
}) {
  const { ref, frameSize, onLayout } = usePreviewFrame()
  const live = useSharedValue(crop)
  const start = useSharedValue(crop)
  const grab = useSharedValue<CropGrab>('move')

  useEffect(() => {
    live.set(crop)
  }, [live, crop])

  const sourceRect = (frame: Size): Rect => {
    'worklet'
    const fit = fitBox(source, NO_CROP, frame)
    return {
      x: (frame.width - fit.width) / 2,
      y: (frame.height - fit.height) / 2,
      width: fit.width,
      height: fit.height,
    }
  }

  const window = useDerivedValue((): Window => {
    const frame = frameSize.get()
    const rect = sourceRect(frame)
    const current = live.get()
    return {
      width: frame.width,
      height: frame.height,
      x0: rect.x + current.left * rect.width,
      y0: rect.y + current.top * rect.height,
      x1: rect.x + (1 - current.right) * rect.width,
      y1: rect.y + (1 - current.bottom) * rect.height,
    }
  })

  const pan = usePanGesture({
    onBegin: (event) => {
      const rect = sourceRect(frameSize.get())
      start.set(live.get())
      grab.set(
        cropGrabAt(
          (event.x - rect.x) / rect.width,
          (event.y - rect.y) / rect.height,
          live.get(),
          GRAB_SLOP / Math.max(1, Math.min(rect.width, rect.height))
        )
      )
    },
    onUpdate: (event) => {
      const rect = sourceRect(frameSize.get())
      live.set(
        dragCrop(
          start.get(),
          grab.get(),
          event.translationX / rect.width,
          event.translationY / rect.height,
          aspect
        )
      )
    },
    onDeactivate: () => {
      scheduleOnRN(onCrop, live.get())
    },
  })

  return (
    <GestureDetector gesture={pan}>
      <View
        ref={ref}
        accessible
        accessibilityLabel={strings.framing.cropArea}
        style={styles.frame}
        onLayout={onLayout}
      >
        <CropPiece window={window} style={styles.dim} place={dimAbove} />
        <CropPiece window={window} style={styles.dim} place={dimBelow} />
        <CropPiece window={window} style={styles.dim} place={dimLeft} />
        <CropPiece window={window} style={styles.dim} place={dimRight} />
        <CropPiece window={window} style={styles.line} place={lineTop} />
        <CropPiece window={window} style={styles.line} place={lineBottom} />
        <CropPiece window={window} style={styles.line} place={lineLeft} />
        <CropPiece window={window} style={styles.line} place={lineRight} />
        <CropCorner window={window} style={styles.topLeft} at={topLeft} />
        <CropCorner window={window} style={styles.topRight} at={topRight} />
        <CropCorner window={window} style={styles.bottomLeft} at={bottomLeft} />
        <CropCorner
          window={window}
          style={styles.bottomRight}
          at={bottomRight}
        />
      </View>
    </GestureDetector>
  )
}

function CropPiece({
  window,
  style,
  place,
}: {
  window: SharedValue<Window>
  style: ViewStyle
  place: (window: Window) => Rect
}) {
  const animated = useAnimatedStyle(() => {
    const rect = place(window.get())
    return {
      transform: [
        { translateX: rect.x },
        { translateY: rect.y },
        { scaleX: Math.max(0, rect.width) },
        { scaleY: Math.max(0, rect.height) },
      ],
    }
  })
  return <Animated.View pointerEvents='none' style={[style, animated]} />
}

function CropCorner({
  window,
  style,
  at,
}: {
  window: SharedValue<Window>
  style: ViewStyle
  at: (window: Window) => { x: number; y: number }
}) {
  const animated = useAnimatedStyle(() => {
    const point = at(window.get())
    return { transform: [{ translateX: point.x }, { translateY: point.y }] }
  })
  return <Animated.View pointerEvents='none' style={[style, animated]} />
}

const piece = {
  position: 'absolute',
  left: 0,
  top: 0,
  width: 1,
  height: 1,
  transformOrigin: 'left top',
} as const

const corner = {
  position: 'absolute',
  left: 0,
  top: 0,
  width: CORNER,
  height: CORNER,
  borderColor: media.foreground,
} as const

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  dim: { ...piece, backgroundColor: media.dim },
  line: { ...piece, backgroundColor: media.foreground },
  topLeft: {
    ...corner,
    borderLeftWidth: CORNER_LINE,
    borderTopWidth: CORNER_LINE,
  },
  topRight: {
    ...corner,
    borderRightWidth: CORNER_LINE,
    borderTopWidth: CORNER_LINE,
  },
  bottomLeft: {
    ...corner,
    borderLeftWidth: CORNER_LINE,
    borderBottomWidth: CORNER_LINE,
  },
  bottomRight: {
    ...corner,
    borderRightWidth: CORNER_LINE,
    borderBottomWidth: CORNER_LINE,
  },
})
