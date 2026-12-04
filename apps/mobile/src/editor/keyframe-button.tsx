import {
  addKeyframe,
  clipDurationUs,
  type KeyframeTarget,
  layoutClips,
  overlayEndUs,
  removeKeyframe,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { type SharedValue, useAnimatedReaction } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Button } from '@/components/ui/button'
import { Colors } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useEditor } from './editor-store'
import { type KeyframeStatus, keyframeStatus } from './timeline/keyframes'

export function KeyframeButton({
  playheadUs,
}: {
  playheadUs: SharedValue<number>
}) {
  const subject = useKeyframeSubject()
  const edit = useEditor((state) => state.edit)
  const [status, setStatus] = useState<KeyframeStatus>('unavailable')
  const item = subject?.item ?? null
  const target = subject?.target ?? null

  useAnimatedReaction(
    () => keyframeStatus(item, playheadUs.get()),
    (next, previous) => {
      if (next !== previous) scheduleOnRN(setStatus, next)
    },
    [item]
  )

  const onKeyframe = status === 'remove'
  return (
    <Button
      variant='ghost'
      size='icon'
      accessibilityLabel={
        onKeyframe ? strings.keyframes.remove : strings.keyframes.add
      }
      disabled={status === 'unavailable'}
      onPress={() => {
        if (!target) return
        void Haptics.selectionAsync()
        const timeUs = playheadUs.get()
        edit((current) =>
          onKeyframe
            ? removeKeyframe(current, target, timeUs)
            : addKeyframe(current, target, timeUs)
        )
      }}
    >
      <View style={[styles.rhombus, styles[status]]} />
    </Button>
  )
}

const useKeyframeSubject = () => {
  const overlay = useEditor((state) =>
    state.history.present.overlays.find(
      (candidate) => candidate.id === state.selectedOverlayId
    )
  )
  const text = useEditor((state) =>
    state.history.present.texts.find(
      (candidate) => candidate.id === state.selectedTextId
    )
  )
  const clip = useEditor((state) =>
    state.history.present.clips.find(
      (candidate) => candidate.id === state.selectedClipId
    )
  )
  const clipStartUs = useEditor(
    (state) =>
      layoutClips(state.history.present.clips).find(
        (candidate) => candidate.id === state.selectedClipId
      )?.startUs ?? 0
  )
  if (overlay)
    return {
      target: { kind: 'overlay', id: overlay.id } satisfies KeyframeTarget,
      item: { ...overlay, endUs: overlayEndUs(overlay) },
    }
  if (text)
    return {
      target: { kind: 'text', id: text.id } satisfies KeyframeTarget,
      item: text,
    }
  if (clip)
    return {
      target: { kind: 'clip', id: clip.id } satisfies KeyframeTarget,
      item: {
        startUs: clipStartUs,
        endUs: clipStartUs + clipDurationUs(clip),
        keyframes: clip.keyframes,
      },
    }
  return null
}

const styles = StyleSheet.create({
  rhombus: {
    width: 13,
    height: 13,
    borderWidth: 2,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  unavailable: { borderColor: Colors.textSecondary },
  add: { borderColor: Colors.text },
  remove: { borderColor: Colors.keyframe, backgroundColor: Colors.keyframe },
})
