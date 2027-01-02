import { Pressable, Text, View } from 'react-native'
import { createStyles } from '@/theme/use-theme'
import { Slider } from './slider'
import { font, MIN_TOUCH } from './tokens'

export function SteppedSlider({
  labels,
  index,
  disabled = false,
  accessibilityLabel,
  accessibilityValueText,
  labelLines = 1,
  labelPlacement = 'edges',
  onIndexChange,
  onIndexCommit,
}: {
  labels: readonly string[]
  index: number
  disabled?: boolean
  accessibilityLabel: string
  accessibilityValueText?: string
  labelLines?: number
  labelPlacement?: 'edges' | 'centered'
  onIndexChange?: (index: number) => void
  onIndexCommit?: (index: number) => void
}) {
  const styles = useStyles()
  const last = labels.length - 1
  const fixed = disabled || last < 1
  const leftOf = (step: number) =>
    `${(last > 0 ? step / last : 0) * 100}%` as const
  const centered = labelPlacement === 'centered'
  const stopStyle = (step: number) => {
    if (centered) {
      const width = 100 / Math.max(last, 1)
      return [
        styles.stop,
        { left: `${(step - 0.5) * width}%`, width: `${width}%` } as const,
      ]
    }
    if (step === 0) return styles.first
    if (step === last) return styles.last
    return [styles.middle, { left: leftOf(step) }]
  }
  return (
    <View style={centered ? styles.inset : null}>
      <View style={styles.track}>
        {labels.map((label, step) => (
          <View
            key={label}
            style={[
              styles.tick,
              { left: leftOf(step) },
              step <= index ? styles.reached : null,
            ]}
          />
        ))}
        <Slider
          value={index}
          min={0}
          max={Math.max(last, 1)}
          step={1}
          disabled={fixed}
          accessibilityLabel={accessibilityLabel}
          accessibilityValueText={accessibilityValueText ?? labels[index]}
          onValueChange={onIndexChange}
          onValueCommit={
            onIndexCommit
              ? (value) => onIndexCommit(Math.round(value))
              : undefined
          }
        />
      </View>
      <View style={{ height: font.label.lineHeight * labelLines }}>
        {labels.map((label, step) => (
          <Pressable
            key={label}
            accessible={false}
            disabled={fixed}
            hitSlop={HIT_SLOP}
            onPress={() => {
              onIndexChange?.(step)
              onIndexCommit?.(step)
            }}
            style={stopStyle(step)}
          >
            <Text
              numberOfLines={labelLines}
              style={[
                styles.label,
                centered || (step > 0 && step < last) ? styles.center : null,
                !centered && step > 0 && step === last ? styles.end : null,
                step === index ? styles.selected : null,
              ]}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const TICK_WIDTH = 2

const TICK_HEIGHT = 10

const STOP_WIDTH = 96

const INSET = 24

const HIT_SLOP = { top: 8, bottom: 12 }

const useStyles = createStyles((colors) => ({
  track: { flexDirection: 'row', height: MIN_TOUCH },
  tick: {
    position: 'absolute',
    top: (MIN_TOUCH - TICK_HEIGHT) / 2,
    width: TICK_WIDTH,
    height: TICK_HEIGHT,
    marginLeft: -TICK_WIDTH / 2,
    borderRadius: TICK_WIDTH / 2,
    backgroundColor: colors.border,
    pointerEvents: 'none',
  },
  reached: { backgroundColor: colors.tint },
  inset: { marginHorizontal: INSET },
  stop: { position: 'absolute', alignItems: 'center' },
  first: { position: 'absolute', left: 0 },
  last: { position: 'absolute', right: 0 },
  middle: {
    position: 'absolute',
    width: STOP_WIDTH,
    marginLeft: -STOP_WIDTH / 2,
    alignItems: 'center',
  },
  label: {
    ...font.label,
    color: colors.mutedForeground,
    fontVariant: ['tabular-nums'],
  },
  center: { textAlign: 'center' },
  end: { textAlign: 'right' },
  selected: { color: colors.foreground },
}))
