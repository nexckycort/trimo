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
  onIndexChange,
  onIndexCommit,
}: {
  labels: readonly string[]
  index: number
  disabled?: boolean
  accessibilityLabel: string
  accessibilityValueText?: string
  labelLines?: number
  onIndexChange?: (index: number) => void
  onIndexCommit?: (index: number) => void
}) {
  const styles = useStyles()
  const last = labels.length - 1
  const fixed = disabled || last < 1
  const leftOf = (step: number) =>
    `${(last > 0 ? step / last : 0) * 100}%` as const
  return (
    <View>
      <View style={styles.track}>
        {labels.map((label, step) => (
          <View key={label} style={[styles.tick, { left: leftOf(step) }]} />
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
            style={
              step === 0
                ? styles.first
                : step === last
                  ? styles.last
                  : [styles.middle, { left: leftOf(step) }]
            }
          >
            <Text
              numberOfLines={labelLines}
              style={[
                styles.label,
                step === 0 ? null : step === last ? styles.end : styles.center,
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
