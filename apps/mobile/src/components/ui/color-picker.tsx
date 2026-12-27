import {
  Canvas,
  Circle,
  Group,
  LinearGradient,
  RoundedRect,
  vec,
} from '@shopify/react-native-skia'
import { normalizeHex } from '@trimo/core'
import { useEffect, useState } from 'react'
import {
  type AccessibilityActionEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { createStyles } from '@/theme/use-theme'
import {
  type Hsv,
  hexToRgb,
  hsvToHex,
  parseChannel,
  rgbToHex,
  rgbToHsv,
  unitAt,
} from './color-math'
import { Input } from './input'
import { font, radius, space } from './tokens'

export type ColorPickerLabels = {
  field: string
  hue: string
  hex: string
  red: string
  green: string
  blue: string
}

export function ColorPicker({
  value,
  labels,
  onValueChange,
}: {
  value: string
  labels: ColorPickerLabels
  onValueChange: (hex: string) => void
}) {
  const styles = useStyles()
  const initial = rgbToHsv(hexToRgb(value))
  const hsv = useSharedValue(initial)
  const [selected, setSelected] = useState({ value, hue: initial.h })
  if (value !== selected.value)
    setSelected({ value, hue: initial.s === 0 ? selected.hue : initial.h })

  useEffect(() => {
    const current = hsv.get()
    if (hsvToHex(current) === value) return
    const next = rgbToHsv(hexToRgb(value))
    const h = next.s === 0 ? current.h : next.h
    hsv.set({ ...next, h })
  }, [value, hsv])

  const live = useDerivedValue(() => hsvToHex(hsv.get()))
  const preview = useAnimatedStyle(() => ({ backgroundColor: live.get() }))
  const commit = (next: Hsv) => {
    const hex = hsvToHex(next)
    setSelected({ value: hex, hue: next.h })
    onValueChange(hex)
  }

  return (
    <View style={styles.picker}>
      <SaturationField label={labels.field} hsv={hsv} onCommit={commit} />
      <HueBar
        label={labels.hue}
        degrees={Math.round(selected.hue)}
        hsv={hsv}
        onCommit={commit}
      />
      <View style={styles.values}>
        <Animated.View style={[styles.preview, preview]} />
        <HexInput
          label={labels.hex}
          value={value}
          onValueChange={onValueChange}
        />
      </View>
      <View style={styles.values}>
        {CHANNELS.map((channel) => (
          <ChannelInput
            key={channel}
            label={labels[channel]}
            value={hexToRgb(value)[CHANNEL_KEYS[channel]]}
            onValueChange={(next) =>
              onValueChange(
                rgbToHex({ ...hexToRgb(value), [CHANNEL_KEYS[channel]]: next })
              )
            }
          />
        ))}
      </View>
    </View>
  )
}

function SaturationField({
  label,
  hsv,
  onCommit,
}: {
  label: string
  hsv: SharedValue<Hsv>
  onCommit: (next: Hsv) => void
}) {
  const styles = useStyles()
  const width = useSharedValue(0)
  const pick = (x: number, y: number) => {
    'worklet'
    hsv.set({
      h: hsv.get().h,
      s: unitAt(x, width.get()),
      v: 1 - unitAt(y, FIELD_HEIGHT),
    })
  }
  const pan = usePanGesture({
    minDistance: 0,
    onActivate: (event) => pick(event.x, event.y),
    onUpdate: (event) => pick(event.x, event.y),
    onDeactivate: () => scheduleOnRN(onCommit, hsv.get()),
  })
  const hueColor = useDerivedValue(() =>
    hsvToHex({ h: hsv.get().h, s: 1, v: 1 })
  )
  const end = useDerivedValue(() => vec(width.get(), 0))
  const thumbX = useDerivedValue(() =>
    Math.min(
      Math.max(hsv.get().s * width.get(), THUMB_REACH),
      Math.max(THUMB_REACH, width.get() - THUMB_REACH)
    )
  )
  const thumbY = useDerivedValue(() =>
    Math.min(
      Math.max((1 - hsv.get().v) * FIELD_HEIGHT, THUMB_REACH),
      FIELD_HEIGHT - THUMB_REACH
    )
  )
  const thumbColor = useDerivedValue(() => hsvToHex(hsv.get()))
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityLabel={label}
        onLayout={(event) => width.set(event.nativeEvent.layout.width)}
        style={styles.field}
      >
        <Canvas style={StyleSheet.absoluteFill}>
          <RoundedRect
            x={0}
            y={0}
            width={width}
            height={FIELD_HEIGHT}
            r={radius.md}
            color={hueColor}
          />
          <RoundedRect
            x={0}
            y={0}
            width={width}
            height={FIELD_HEIGHT}
            r={radius.md}
          >
            <LinearGradient start={vec(0, 0)} end={end} colors={FIELD_TINT} />
          </RoundedRect>
          <RoundedRect
            x={0}
            y={0}
            width={width}
            height={FIELD_HEIGHT}
            r={radius.md}
          >
            <LinearGradient
              start={vec(0, 0)}
              end={vec(0, FIELD_HEIGHT)}
              colors={FIELD_SHADE}
            />
          </RoundedRect>
          <Thumb x={thumbX} y={thumbY} fill={thumbColor} />
        </Canvas>
      </View>
    </GestureDetector>
  )
}

function HueBar({
  label,
  degrees,
  hsv,
  onCommit,
}: {
  label: string
  degrees: number
  hsv: SharedValue<Hsv>
  onCommit: (next: Hsv) => void
}) {
  const styles = useStyles()
  const width = useSharedValue(0)
  const pick = (x: number) => {
    'worklet'
    hsv.set({ ...hsv.get(), h: unitAt(x, width.get()) * 359.9 })
  }
  const pan = usePanGesture({
    minDistance: 0,
    onActivate: (event) => pick(event.x),
    onUpdate: (event) => pick(event.x),
    onDeactivate: () => scheduleOnRN(onCommit, hsv.get()),
  })
  const end = useDerivedValue(() => vec(width.get(), 0))
  const thumbX = useDerivedValue(() =>
    Math.min(
      Math.max((hsv.get().h / 360) * width.get(), THUMB_REACH),
      Math.max(THUMB_REACH, width.get() - THUMB_REACH)
    )
  )
  const thumbColor = useDerivedValue(() =>
    hsvToHex({ h: hsv.get().h, s: 1, v: 1 })
  )
  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const step = event.nativeEvent.actionName === 'increment' ? 10 : -10
    const current = hsv.get()
    const next = { ...current, h: (current.h + step + 360) % 360 }
    hsv.set(next)
    onCommit(next)
  }
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole='adjustable'
        accessibilityLabel={label}
        accessibilityValue={{ text: `${degrees}°` }}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
        onLayout={(event) => width.set(event.nativeEvent.layout.width)}
        style={styles.hue}
      >
        <Canvas style={StyleSheet.absoluteFill}>
          <RoundedRect
            x={0}
            y={HUE_INSET}
            width={width}
            height={HUE_HEIGHT - HUE_INSET * 2}
            r={(HUE_HEIGHT - HUE_INSET * 2) / 2}
          >
            <LinearGradient start={vec(0, 0)} end={end} colors={RAINBOW} />
          </RoundedRect>
          <Thumb x={thumbX} y={HUE_HEIGHT / 2} fill={thumbColor} />
        </Canvas>
      </View>
    </GestureDetector>
  )
}

function Thumb({
  x,
  y,
  fill,
}: {
  x: SharedValue<number>
  y: SharedValue<number> | number
  fill: SharedValue<string>
}) {
  return (
    <Group>
      <Circle cx={x} cy={y} r={THUMB_REACH} color='rgba(0, 0, 0, 0.35)' />
      <Circle cx={x} cy={y} r={THUMB} color='#ffffff' />
      <Circle cx={x} cy={y} r={THUMB - 3} color={fill} />
    </Group>
  )
}

function HexInput({
  label,
  value,
  onValueChange,
}: {
  label: string
  value: string
  onValueChange: (hex: string) => void
}) {
  const styles = useStyles()
  const [text, setText] = useState(() => value.toUpperCase())
  const [synced, setSynced] = useState(value)
  if (synced !== value) {
    setSynced(value)
    setText(value.toUpperCase())
  }
  return (
    <View style={styles.hex}>
      <Text style={styles.label}>{label}</Text>
      <Input
        value={text}
        onChangeText={(next) => {
          setText(next)
          const hex = normalizeHex(next)
          if (hex && next.replace('#', '').trim().length === 6)
            onValueChange(hex)
        }}
        onEndEditing={() => {
          const hex = normalizeHex(text)
          if (hex) onValueChange(hex)
          setText((hex ?? value).toUpperCase())
        }}
        autoCapitalize='characters'
        autoCorrect={false}
        maxLength={7}
        returnKeyType='done'
        accessibilityLabel={label}
      />
    </View>
  )
}

function ChannelInput({
  label,
  value,
  onValueChange,
}: {
  label: string
  value: number
  onValueChange: (value: number) => void
}) {
  const styles = useStyles()
  const [text, setText] = useState(String(value))
  const [synced, setSynced] = useState(value)
  if (synced !== value) {
    setSynced(value)
    setText(String(value))
  }
  return (
    <View style={styles.channel}>
      <Text style={styles.label}>{label}</Text>
      <Input
        value={text}
        onChangeText={(next) => {
          setText(next)
          const channel = parseChannel(next)
          if (channel !== null) onValueChange(channel)
        }}
        onEndEditing={() => setText(String(value))}
        keyboardType='number-pad'
        maxLength={3}
        returnKeyType='done'
        accessibilityLabel={label}
      />
    </View>
  )
}

const FIELD_HEIGHT = 176
const HUE_HEIGHT = 32
const HUE_INSET = 6
const THUMB = 11
const THUMB_REACH = THUMB + 2

const FIELD_TINT = ['#ffffff', 'rgba(255, 255, 255, 0)']
const FIELD_SHADE = ['rgba(0, 0, 0, 0)', '#000000']
const RAINBOW = [
  '#ff0000',
  '#ffff00',
  '#00ff00',
  '#00ffff',
  '#0000ff',
  '#ff00ff',
  '#ff0000',
]

const CHANNELS = ['red', 'green', 'blue'] as const
const CHANNEL_KEYS = { red: 'r', green: 'g', blue: 'b' } as const

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }]

const useStyles = createStyles((colors) => ({
  picker: { gap: space.md },
  field: { height: FIELD_HEIGHT },
  hue: { height: HUE_HEIGHT },
  values: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  preview: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
  },
  hex: { flex: 1, gap: space.xs },
  channel: { flex: 1, gap: space.xs },
  label: { ...font.label, color: colors.mutedForeground },
}))
