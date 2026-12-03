import {
  addKeyframe,
  type KeyframeTarget,
  overlayEndUs,
  removeKeyframe,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Pressable } from 'react-native'
import { type SharedValue, useAnimatedReaction } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Colors } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useEditor } from './editor-store'
import { type KeyframeStatus, keyframeStatus } from './timeline/keyframes'

export function KeyframeButton({
  playheadUs,
}: {
  playheadUs: SharedValue<number>
}) {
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
  const edit = useEditor((state) => state.edit)
  const [status, setStatus] = useState<KeyframeStatus>('unavailable')
  const item = overlay
    ? { ...overlay, endUs: overlayEndUs(overlay) }
    : (text ?? null)
  const target: KeyframeTarget | null = overlay
    ? { kind: 'overlay', id: overlay.id }
    : text
      ? { kind: 'text', id: text.id }
      : null

  useAnimatedReaction(
    () => keyframeStatus(item, playheadUs.get()),
    (next, previous) => {
      if (next !== previous) scheduleOnRN(setStatus, next)
    },
    [item]
  )

  const onKeyframe = status === 'remove'
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={
        onKeyframe ? strings.keyframes.remove : strings.keyframes.add
      }
      accessibilityState={{ disabled: status === 'unavailable' }}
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
      hitSlop={8}
    >
      <SymbolView
        name={
          onKeyframe
            ? { ios: 'diamond.fill', android: 'diamond', web: 'diamond' }
            : { ios: 'diamond', android: 'diamond', web: 'diamond' }
        }
        size={20}
        tintColor={
          status === 'unavailable'
            ? Colors.textSecondary
            : onKeyframe
              ? Colors.keyframe
              : Colors.text
        }
      />
    </Pressable>
  )
}
