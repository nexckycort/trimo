import { formatTimecode } from '@trimo/core'
import { useEffect } from 'react'
import { TextInput } from 'react-native'
import {
  createAnimatedComponent,
  type SharedValue,
  useAnimatedProps,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated'
import { createStyles } from '@/theme/use-theme'
import { formatTimecodeWorklet } from './timeline/geometry'

const AnimatedTextInput = createAnimatedComponent(TextInput)

export function Timecode({
  playheadUs,
  durationUs,
}: {
  playheadUs: SharedValue<number>
  durationUs: number
}) {
  const styles = useStyles()
  const total = formatTimecode(durationUs)
  const shown = useSharedValue(
    `${formatTimecodeWorklet(playheadUs.get())} / ${total}`
  )
  useAnimatedReaction(
    () => Math.floor(Math.max(0, playheadUs.get()) / 1_000_000),
    (second, previous) => {
      if (second !== previous)
        shown.set(`${formatTimecodeWorklet(second * 1_000_000)} / ${total}`)
    }
  )
  useEffect(() => {
    shown.set(`${formatTimecode(playheadUs.get())} / ${total}`)
  }, [total, playheadUs, shown])
  const animatedProps = useAnimatedProps(() => ({
    text: shown.get(),
    defaultValue: shown.get(),
  }))

  return (
    <AnimatedTextInput
      testID='timecode'
      editable={false}
      underlineColorAndroid='transparent'
      style={styles.text}
      animatedProps={animatedProps}
    />
  )
}

const useStyles = createStyles((colors) => ({
  text: {
    color: colors.foreground,
    fontVariant: ['tabular-nums'],
    fontSize: 13,
    padding: 0,
  },
}))
