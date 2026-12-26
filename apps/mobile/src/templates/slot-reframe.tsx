import {
  clipTransformAt,
  type Crop,
  layoutClips,
  panCrop,
  setClipCrop,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { type AccessibilityActionEvent, StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import { useDerivedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useEditor } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { newGuide, NO_SNAP } from '@/editor/transform-geometry'
import { usePreviewFrame } from '@/editor/use-preview-frame'
import { strings } from '@/i18n/strings'
import { ReframeGuides } from './reframe-guides'
import {
  type HeldFrame,
  reframed,
  reframeGuides,
  sameCrop,
  shownCrop,
} from './slot-framing'

const STEP = 0.1
const WHOLE: Crop = { left: 0, top: 0, right: 0, bottom: 0 }

export function SlotReframe() {
  const { edit, pause, playheadUs, playing, previewRef } = useTool()
  const { ref, frameSize, onLayout } = usePreviewFrame()
  const held = useSharedValue<HeldFrame | null>(null)
  const crop = useSharedValue<Crop>(WHOLE)
  const dragging = useSharedValue(false)
  const moving = useDerivedValue(() => dragging.get() && held.get() !== null)
  const shown = useDerivedValue(() =>
    shownCrop(
      crop.get(),
      held.get()?.flipX ?? false,
      held.get()?.flipY ?? false
    )
  )
  const guides = useDerivedValue(() =>
    moving.get() ? reframeGuides(shown.get()) : NO_SNAP
  )

  const grabShown = (): HeldFrame | null => {
    const timeUs = playheadUs.get()
    const { width, height } = frameSize.get()
    const clip = layoutClips(
      useEditor.getState().history.present.clips
    ).findLast((candidate) => candidate.startUs <= timeUs)
    if (!clip || width === 0 || height === 0) return null
    const scale = clipTransformAt(clip, timeUs).scale
    return {
      clipId: clip.id,
      startUs: clip.startUs,
      crop: clip.crop,
      flipX: clip.flipX,
      flipY: clip.flipY,
      width: width * scale,
      height: height * scale,
    }
  }

  const grab = () => {
    const grabbed = grabShown()
    if (playing.get()) void pause()
    if (!grabbed) return
    crop.set(grabbed.crop)
    held.set(grabbed)
  }

  const show = (startUs: number, next: Crop) =>
    void previewRef.current?.setCrop(
      startUs,
      next.left,
      next.top,
      next.right,
      next.bottom
    )

  const drop = (dropped: HeldFrame, next: Crop) => {
    show(dropped.startUs, next)
    edit((project) => setClipCrop(project, dropped.clipId, next))
  }

  const pan = usePanGesture({
    maxPointers: 1,
    minDistance: 6,
    onActivate: () => {
      held.set(null)
      dragging.set(true)
      scheduleOnRN(grab)
    },
    onUpdate: (event) => {
      const frame = held.get()
      if (!frame) return
      const previous = crop.get()
      const next = reframed(frame, event.translationX, event.translationY)
      if (sameCrop(next, previous)) return
      const { flipX, flipY } = frame
      if (
        newGuide(
          reframeGuides(shownCrop(next, flipX, flipY)),
          reframeGuides(shownCrop(previous, flipX, flipY))
        )
      )
        scheduleOnRN(guideFeedback)
      crop.set(next)
      scheduleOnRN(show, frame.startUs, next)
    },
    onDeactivate: (event) => {
      const frame = held.get()
      dragging.set(false)
      if (!frame) return
      scheduleOnRN(drop, frame, event.canceled ? frame.crop : crop.get())
    },
  })

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const frame = grabShown()
    if (!frame) return
    const step = event.nativeEvent.actionName === 'increment' ? -STEP : STEP
    edit((project) =>
      setClipCrop(project, frame.clipId, panCrop(frame.crop, step, step))
    )
  }

  return (
    <GestureDetector gesture={pan}>
      <View
        ref={ref}
        testID='slot-reframe'
        accessible
        accessibilityRole='adjustable'
        accessibilityLabel={strings.templates.reframe}
        accessibilityHint={strings.templates.reframeHint}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
        onLayout={onLayout}
        style={StyleSheet.absoluteFill}
      >
        <ReframeGuides shown={shown} moving={moving} guides={guides} />
      </View>
    </GestureDetector>
  )
}

const guideFeedback = () => void Haptics.selectionAsync()

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }]
