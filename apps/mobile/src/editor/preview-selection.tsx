import { type ReactNode, use } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler'
import type { SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { currentSelection, useEditor, useProject } from './editor-store'
import { useCroppingClipId } from './framing/crop-store'
import { useMasking } from './look/mask-store'
import {
  grabsBlockCorner,
  grabsBlockWords,
  previewHitAt,
  previewTargets,
} from './preview-hit'
import { StageInsetContext, stageHitSlop, stageInset } from './preview-stage'
import { usePreviewFrame } from './use-preview-frame'

export function PreviewSelection({
  playheadUs,
  children,
}: {
  playheadUs: SharedValue<number>
  children: ReactNode
}) {
  const targets = previewTargets(useProject())
  const selected = useEditor(currentSelection)
  const setSelection = useEditor((state) => state.setSelection)
  const setEditingText = useEditor((state) => state.setEditingText)
  const cropping = useCroppingClipId() !== null
  const masking = useMasking()
  const { ref, frameSize, onLayout } = usePreviewFrame()
  const hitSlop = stageHitSlop(use(StageInsetContext))

  const tap = useTapGesture({
    enabled: !cropping && !masking,
    cancelsJSResponder: false,
    hitSlop,
    onActivate: (event) => {
      const point = { x: event.x, y: event.y }
      const frame = frameSize.get()
      const timeUs = playheadUs.get()
      const inset = stageInset.get()
      if (grabsBlockCorner(targets, point, frame, timeUs, selected, inset))
        return
      const hit = previewHitAt(targets, point, frame, timeUs, selected)
      if (hit?.scope === selected?.scope && hit?.id === selected?.id) {
        if (grabsBlockWords(targets, point, frame, timeUs, selected))
          scheduleOnRN(setEditingText, true)
        return
      }
      scheduleOnRN(setSelection, hit)
    },
  })

  return (
    <GestureDetector gesture={tap}>
      <View
        ref={ref}
        style={StyleSheet.absoluteFill}
        hitSlop={hitSlop}
        onLayout={onLayout}
      >
        {children}
      </View>
    </GestureDetector>
  )
}
