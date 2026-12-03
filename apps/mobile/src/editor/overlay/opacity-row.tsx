import { type Overlay, setTransformAt } from '@trimo/core'
import { SymbolView } from 'expo-symbols'
import { StyleSheet, TextInput, View } from 'react-native'
import {
  createAnimatedComponent,
  type SharedValue,
  useAnimatedProps,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { VolumeSlider } from '../audio/volume-slider'
import { useEditor } from '../editor-store'
import { transformAt } from '../timeline/keyframes'

const AnimatedTextInput = createAnimatedComponent(TextInput)

export function OpacityRow({
  overlay,
  playheadUs,
}: {
  overlay: Overlay
  playheadUs: SharedValue<number>
}) {
  const edit = useEditor((state) => state.edit)
  const level = useSharedValue(overlay.transform.opacity)

  // oxlint-disable-next-line react-doctor/rn-animation-reaction-as-derived -- the slider writes this level while dragging
  useAnimatedReaction(
    () => transformAt(overlay, playheadUs.get()).opacity,
    (opacity) => level.set(opacity),
    [overlay]
  )

  const percent = useAnimatedProps(() => {
    const text = `${Math.round(level.get() * 100)}%`
    return { text, defaultValue: text }
  })

  return (
    <View style={styles.row}>
      <SymbolView
        name={{
          ios: 'circle.lefthalf.filled',
          android: 'opacity',
          web: 'opacity',
        }}
        size={18}
        tintColor={Colors.text}
      />
      <VolumeSlider
        label={strings.overlay.opacity}
        value={overlay.transform.opacity}
        level={level}
        onChange={(opacity) => {
          const timeUs = playheadUs.get()
          edit((current) =>
            setTransformAt(current, overlay.id, timeUs, { opacity })
          )
        }}
      />
      <AnimatedTextInput
        editable={false}
        underlineColorAndroid='transparent'
        style={styles.percent}
        animatedProps={percent}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  percent: {
    minWidth: 40,
    padding: 0,
    textAlign: 'right',
    color: Colors.textSecondary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
})
