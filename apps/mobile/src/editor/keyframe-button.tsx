import { addKeyframe, removeKeyframe } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { type SharedValue, useAnimatedReaction } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Button } from '@/components/ui/button'
import { Colors } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useEditor } from './editor-store'
import { useKeyframeSubject } from './keyframes/use-keyframe-subject'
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
