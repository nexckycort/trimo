import { createContext, type ReactNode, use, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { createStyles, useColors } from '@/theme/use-theme'
import { font, MIN_TOUCH, motion, space } from './tokens'

type TriggerLayout = { x: number; width: number }

type TabsContextValue = {
  value: string
  onValueChange: (value: string) => void
  layouts: SharedValue<Record<string, TriggerLayout>>
}

const TabsContext = createContext<TabsContextValue | null>(null)

const TabsTriggerContext = createContext({ selected: false })

export function Tabs({
  value: valueProp,
  defaultValue = '',
  onValueChange,
  children,
}: {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  children: ReactNode
}) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue)
  const layouts = useSharedValue<Record<string, TriggerLayout>>({})
  const value = valueProp ?? uncontrolledValue
  const setValue = (next: string) => {
    if (valueProp === undefined) setUncontrolledValue(next)
    onValueChange?.(next)
  }
  return (
    <TabsContext value={{ value, onValueChange: setValue, layouts }}>
      {children}
    </TabsContext>
  )
}

function useTabs() {
  const tabs = use(TabsContext)
  if (!tabs) throw new Error('Tabs parts must be rendered inside Tabs')
  return tabs
}

export function TabsList({ children }: { children: ReactNode }) {
  const styles = useStyles()
  const { value, layouts } = useTabs()
  const indicator = useAnimatedStyle(() => {
    const layout = layouts.get()[value]
    if (!layout) return { opacity: 0 }
    return {
      opacity: 1,
      transform: [
        { translateX: withTiming(layout.x, TIMING) },
        { scaleX: withTiming(layout.width / INDICATOR_BASE, TIMING) },
      ],
    }
  })
  return (
    <View accessibilityRole='tablist' style={styles.list}>
      {children}
      <Animated.View style={[styles.indicator, indicator]} />
    </View>
  )
}

export function TabsTrigger({
  value,
  disabled = false,
  children,
}: {
  value: string
  disabled?: boolean
  children: ReactNode
}) {
  const colors = useColors()
  const styles = useStyles()
  const tabs = useTabs()
  const { onValueChange, layouts } = tabs
  const selected = tabs.value === value
  return (
    <Pressable
      accessibilityRole='tab'
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      android_ripple={{ color: colors.ripple }}
      onPress={() => onValueChange(value)}
      onLayout={(event) => {
        const layout = event.nativeEvent.layout
        layouts.set({
          ...layouts.get(),
          [value]: { x: layout.x, width: layout.width },
        })
      }}
      style={({ pressed }) => [
        styles.trigger,
        pressed && Platform.OS === 'ios' ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <TabsTriggerContext value={{ selected }}>{children}</TabsTriggerContext>
    </Pressable>
  )
}

export function TabsTriggerText({ children }: { children: ReactNode }) {
  const styles = useStyles()
  const { selected } = use(TabsTriggerContext)
  return (
    <Text
      numberOfLines={1}
      style={[styles.label, selected ? styles.selected : null]}
    >
      {children}
    </Text>
  )
}

export function TabsContent({
  value,
  children,
}: {
  value: string
  children: ReactNode
}) {
  const tabs = useTabs()
  if (tabs.value !== value) return null
  return <>{children}</>
}

const INDICATOR_BASE = 100

const TIMING = {
  duration: motion.enterMs,
  easing: Easing.out(Easing.cubic),
}

const useStyles = createStyles((colors) => ({
  list: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  trigger: {
    flex: 1,
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  pressed: { backgroundColor: colors.pressed },
  disabled: { opacity: 0.4 },
  label: { ...font.label, fontSize: 14, color: colors.mutedForeground },
  selected: { color: colors.foreground },
  indicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: INDICATOR_BASE,
    height: 2,
    transformOrigin: 'left',
    backgroundColor: colors.foreground,
  },
}))
