import { formatTimecode } from '@trimo/core'
import { StyleSheet, TextInput } from 'react-native'
import {
  createAnimatedComponent,
  type SharedValue,
  useAnimatedProps,
} from 'react-native-reanimated'
import { Colors } from '@/constants/theme'
import { formatTimecodeWorklet } from './timeline/geometry'

const AnimatedTextInput = createAnimatedComponent(TextInput)

export function Timecode({
  playheadUs,
  durationUs,
}: {
  playheadUs: SharedValue<number>
  durationUs: number
}) {
  const total = formatTimecode(durationUs)
  const animatedProps = useAnimatedProps(() => {
    const text = `${formatTimecodeWorklet(playheadUs.get())} / ${total}`
    return { text, defaultValue: text }
  })

  return (
    <AnimatedTextInput
      editable={false}
      underlineColorAndroid='transparent'
      style={styles.text}
      animatedProps={animatedProps}
    />
  )
}

const styles = StyleSheet.create({
  text: {
    color: Colors.text,
    fontVariant: ['tabular-nums'],
    fontSize: 13,
    padding: 0,
  },
})
