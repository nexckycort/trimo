import { type Clip, type Crop, nestedInside, type Project } from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import { useState } from 'react'
import { type AccessibilityActionEvent, StyleSheet, View } from 'react-native'
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { strings } from '@/i18n/strings'
import { type Frame, FramedPicture } from './framed-picture'
import {
  pannedCrop,
  type Spans,
  widestSpans,
  zoomedCrop,
  zoomOf,
} from './slot-framing'

export function FrameStage({
  project,
  clip,
  crop,
  zoom,
  widest,
  maxZoom,
}: {
  project: Project
  clip: Clip
  crop: SharedValue<Crop>
  zoom: SharedValue<number>
  widest: Spans
  maxZoom: number
}) {
  const [stage, setStage] = useState<Frame>({ width: 0, height: 0 })
  const asset = project.assets[clip.assetId]
  const ratio = asset
    ? (asset.width * widest.x) / (asset.height * widest.y)
    : project.canvas.width / project.canvas.height
  const width = Math.min(stage.width, stage.height * ratio)
  const frame = { width, height: width / ratio }
  const turnX = clip.flipX ? -1 : 1
  const turnY = clip.flipY ? -1 : 1
  const last = useSharedValue({ x: 0, y: 0 })
  const startZoom = useSharedValue(1)

  const follow = (x: number, y: number) => {
    'worklet'
    const { x: lastX, y: lastY } = last.get()
    last.set({ x, y })
    crop.set(
      pannedCrop(
        crop.get(),
        (turnX * (x - lastX)) / frame.width,
        (turnY * (y - lastY)) / frame.height
      )
    )
  }

  const pan = usePanGesture({
    maxPointers: 1,
    minDistance: 2,
    onActivate: (event) =>
      last.set({ x: event.translationX, y: event.translationY }),
    onUpdate: (event) => follow(event.translationX, event.translationY),
  })
  const pinch = usePinchGesture({
    onActivate: (event) => {
      last.set({ x: event.focalX, y: event.focalY })
      startZoom.set(zoomOf(crop.get(), widest))
    },
    onUpdate: (event) => {
      follow(event.focalX, event.focalY)
      const next = Math.min(Math.max(startZoom.get() * event.scale, 1), maxZoom)
      const x = event.focalX / frame.width
      const y = event.focalY / frame.height
      crop.set(
        zoomedCrop(crop.get(), widest, next, {
          x: turnX < 0 ? 1 - x : x,
          y: turnY < 0 ? 1 - y : y,
        })
      )
      zoom.set(next)
    },
  })
  const gesture = useSimultaneousGestures(pan, pinch)

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const step = event.nativeEvent.actionName === 'increment' ? -STEP : STEP
    crop.set(pannedCrop(crop.get(), step, step))
  }

  return (
    <View
      style={styles.stage}
      onLayout={(event) =>
        setStage({
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        })
      }
    >
      {asset && width > 0 ? (
        <GestureDetector gesture={gesture}>
          <View
            testID='frame-stage'
            accessible
            accessibilityRole='adjustable'
            accessibilityLabel={strings.templates.reframe}
            accessibilityHint={strings.templates.frameHint}
            accessibilityActions={ACTIONS}
            onAccessibilityAction={onAccessibilityAction}
            style={frame}
          >
            <FramedPicture
              uri={asset.uri}
              timeUs={clip.inUs}
              crop={crop}
              widest={widest}
              frame={frame}
              flipX={clip.flipX}
              flipY={clip.flipY}
            >
              <InnerPicture project={project} clipId={clip.id} frame={frame} />
              <Grid />
            </FramedPicture>
            <Corners />
          </View>
        </GestureDetector>
      ) : null}
    </View>
  )
}

function InnerPicture({
  project,
  clipId,
  frame,
}: {
  project: Project
  clipId: string
  frame: Frame
}) {
  const inner = nestedInside(project, clipId)
  const crop = useSharedValue(inner?.clip.crop ?? WHOLE)
  if (!inner) return null
  const size = {
    width: frame.width * inner.scale,
    height: frame.height * inner.scale,
  }
  return (
    <View
      style={[
        styles.inner,
        {
          left: inner.x * frame.width - size.width / 2,
          top: inner.y * frame.height - size.height / 2,
        },
      ]}
    >
      <FramedPicture
        uri={inner.asset.uri}
        timeUs={inner.clip.inUs}
        crop={crop}
        widest={widestSpans(inner.clip.crop)}
        frame={size}
        flipX={inner.clip.flipX}
        flipY={inner.clip.flipY}
      />
    </View>
  )
}

function Grid() {
  return (
    <View style={styles.cover}>
      <View style={[styles.column, { left: THIRD }]} />
      <View style={[styles.column, { right: THIRD }]} />
      <View style={[styles.row, { top: THIRD }]} />
      <View style={[styles.row, { bottom: THIRD }]} />
    </View>
  )
}

function Corners() {
  return (
    <View style={[styles.cover, styles.border]}>
      <View style={[styles.corner, styles.topLeft]} />
      <View style={[styles.corner, styles.topRight]} />
      <View style={[styles.corner, styles.bottomLeft]} />
      <View style={[styles.corner, styles.bottomRight]} />
    </View>
  )
}

const WHOLE: Crop = { left: 0, top: 0, right: 0, bottom: 0 }
const STEP = 0.1
const THIRD = '33.33%'
const THICK = 5
const OUT = -THICK + 1
const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }]

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    margin: Spacing.lg,
  },
  cover: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  inner: { position: 'absolute', opacity: 0.5, pointerEvents: 'none' },
  border: { borderWidth: 2, borderColor: media.guide },
  column: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: media.line,
  },
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: media.line,
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: media.guide,
  },
  topLeft: {
    top: OUT,
    left: OUT,
    borderTopWidth: THICK,
    borderLeftWidth: THICK,
  },
  topRight: {
    top: OUT,
    right: OUT,
    borderTopWidth: THICK,
    borderRightWidth: THICK,
  },
  bottomLeft: {
    bottom: OUT,
    left: OUT,
    borderBottomWidth: THICK,
    borderLeftWidth: THICK,
  },
  bottomRight: {
    bottom: OUT,
    right: OUT,
    borderBottomWidth: THICK,
    borderRightWidth: THICK,
  },
})
