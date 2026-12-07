import { Spacing } from '@trimo/theme'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { useEffect, useState } from 'react'
import {
  Keyboard,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { createStyles, useColors } from '@/theme/use-theme'

const BAR_HEIGHT = 64
const INDICATOR_WIDTH = 28
const BAR_MAX_WIDTH = 480

export const TAB_BAR_CLEARANCE = BAR_HEIGHT + Spacing.xl

export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const colors = useColors()
  const styles = useStyles()
  const keyboardVisible = useKeyboardVisible()
  const windowWidth = useWindowDimensions().width
  const width = Math.min(windowWidth - Spacing.lg * 2, BAR_MAX_WIDTH)
  const tabWidth = useSharedValue(0)
  const position = useSharedValue(state.index)

  useEffect(() => {
    position.set(withTiming(state.index, { duration: 220 }))
  }, [position, state.index])

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: tabWidth.get() > 0 ? 1 : 0,
    transform: [
      {
        translateX:
          position.get() * tabWidth.get() +
          (tabWidth.get() - INDICATOR_WIDTH) / 2,
      },
    ],
  }))

  if (keyboardVisible) return null

  const onLayout = (event: LayoutChangeEvent) =>
    tabWidth.set(event.nativeEvent.layout.width / state.routes.length)

  return (
    <View
      accessibilityRole='tablist'
      onLayout={onLayout}
      style={[
        styles.bar,
        {
          bottom: insets.bottom + Spacing.sm,
          left: (windowWidth - width) / 2,
          width,
        },
      ]}
    >
      <Animated.View style={[styles.indicator, indicatorStyle]} />
      {state.routes.map((route, index) => {
        const options = descriptors[route.key]?.options
        const focused = index === state.index
        const tint = focused ? colors.primary : colors.foreground
        const label = options?.title ?? route.name
        return (
          <Pressable
            key={route.key}
            accessibilityRole='tab'
            accessibilityLabel={label}
            accessibilityState={{ selected: focused }}
            android_ripple={{
              color: colors.border,
              borderless: true,
              radius: 40,
            }}
            onPress={() => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              })
              if (!focused && !event.defaultPrevented) navigateToTab(route.key)
            }}
            style={styles.tab}
          >
            {options?.tabBarIcon?.({ focused, color: tint, size: 24 })}
            <Text style={[styles.label, { color: tint }]}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

function useKeyboardVisible() {
  const [visible, setVisible] = useState(() => Keyboard.isVisible())
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setVisible(true))
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setVisible(false)
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
  return visible
}

const useStyles = createStyles((colors) => ({
  bar: {
    position: 'absolute',
    height: BAR_HEIGHT,
    flexDirection: 'row',
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
    boxShadow: `0 8px 24px ${colors.shadow}`,
  },
  indicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: INDICATOR_WIDTH,
    height: 3,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: colors.primary,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: { fontSize: 12, fontWeight: '600' },
}))
