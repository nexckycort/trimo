import {
  clipTransformAt,
  type Crop,
  layoutClips,
  panCrop,
  setClipCrop,
} from '@trimo/core'
import { useEffect, useRef } from 'react'
import { type AccessibilityActionEvent, StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import { scheduleOnRN } from 'react-native-worklets'
import { cancelPreview, previewEdit, useEditor } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { usePreviewFrame } from '@/editor/use-preview-frame'
import { strings } from '@/i18n/strings'

const STEP = 0.1

type Grab = { clipId: string; crop: Crop; perX: number; perY: number }

export function SlotReframe() {
  const { edit, pause, playheadUs, playing } = useTool()
  const { ref, frameSize, onLayout } = usePreviewFrame()
  const grabbed = useRef<Grab | null>(null)

  useEffect(() => cancelPreview, [])

  const grabShown = (): Grab | null => {
    const timeUs = playheadUs.get()
    const { width, height } = frameSize.get()
    const clip = layoutClips(
      useEditor.getState().history.present.clips
    ).findLast((candidate) => candidate.startUs <= timeUs)
    if (!clip || width === 0 || height === 0) return null
    const scale = clipTransformAt(clip, timeUs).scale
    return {
      clipId: clip.id,
      crop: clip.crop,
      perX: (clip.flipX ? -1 : 1) / (width * scale),
      perY: (clip.flipY ? -1 : 1) / (height * scale),
    }
  }

  const grab = () => {
    grabbed.current = grabShown()
    if (playing.get()) void pause()
  }

  const move = (x: number, y: number) => {
    const held = grabbed.current
    if (!held) return
    previewEdit((project) =>
      setClipCrop(
        project,
        held.clipId,
        panCrop(held.crop, x * held.perX, y * held.perY)
      )
    )
  }

  const drop = (x: number, y: number, canceled: boolean) => {
    const held = grabbed.current
    grabbed.current = null
    cancelPreview()
    if (!held || canceled) return
    edit((project) =>
      setClipCrop(
        project,
        held.clipId,
        panCrop(held.crop, x * held.perX, y * held.perY)
      )
    )
  }

  const pan = usePanGesture({
    maxPointers: 1,
    minDistance: 6,
    onActivate: () => scheduleOnRN(grab),
    onUpdate: (event) =>
      scheduleOnRN(move, event.translationX, event.translationY),
    onDeactivate: (event) =>
      scheduleOnRN(
        drop,
        event.translationX,
        event.translationY,
        event.canceled
      ),
  })

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const shown = grabShown()
    if (!shown) return
    const step = event.nativeEvent.actionName === 'increment' ? -STEP : STEP
    edit((project) =>
      setClipCrop(project, shown.clipId, panCrop(shown.crop, step, step))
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
      />
    </GestureDetector>
  )
}

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }]
