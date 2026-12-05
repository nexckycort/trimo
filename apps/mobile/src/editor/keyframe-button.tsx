import { addKeyframe, isLinkedCaption, removeKeyframe } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { View } from 'react-native'
import { type SharedValue, useAnimatedReaction } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useEditor } from './editor-store'
import { useKeyframeSubject } from './keyframes/use-keyframe-subject'
import { type KeyframeStatus, keyframeStatus } from './timeline/keyframes'

export function KeyframeButton({
  playheadUs,
}: {
  playheadUs: SharedValue<number>
}) {
  const styles = useStyles()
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
        const linked = useEditor
          .getState()
          .history.present.texts.some(
            (text) => text.id === target.id && isLinkedCaption(text)
          )
        edit((current) =>
          onKeyframe
            ? removeKeyframe(current, target, timeUs)
            : addKeyframe(current, target, timeUs)
        )
        if (linked && target.kind === 'text') toast(strings.captions.unlinked)
      }}
    >
      <View style={[styles.rhombus, styles[status]]} />
    </Button>
  )
}

const useStyles = createStyles((colors) => ({
  rhombus: {
    width: 13,
    height: 13,
    borderWidth: 2,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  unavailable: { borderColor: colors.mutedForeground },
  add: { borderColor: colors.foreground },
  remove: { borderColor: colors.keyframe, backgroundColor: colors.keyframe },
}))
