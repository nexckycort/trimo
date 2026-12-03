import { type ReactNode, useEffect } from 'react'
import {
  BackHandler,
  Keyboard,
  Pressable,
  StyleSheet,
  View,
} from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { Portal } from './portal'
import { color } from './tokens'

export function Overlay({
  open,
  progress,
  scrim,
  onRequestClose,
  onBackdropPress,
  children,
}: {
  open: boolean
  progress: SharedValue<number>
  scrim: 'dialog' | 'menu'
  onRequestClose: () => void
  onBackdropPress?: () => void
  children: ReactNode
}) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        onRequestClose()
        return true
      }
    )
    return () => subscription.remove()
  }, [onRequestClose])

  useEffect(() => {
    if (!open) Keyboard.dismiss()
  }, [open])

  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.get() }))

  return (
    <Portal>
      <View
        accessibilityViewIsModal
        onAccessibilityEscape={onRequestClose}
        style={[StyleSheet.absoluteFill, open ? styles.open : styles.closing]}
      >
        <Animated.View style={[scrimStyles[scrim], scrimStyle]}>
          <Pressable
            accessible={false}
            importantForAccessibility='no'
            disabled={!onBackdropPress}
            onPress={onBackdropPress}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        {children}
      </View>
    </Portal>
  )
}

const styles = StyleSheet.create({
  open: { pointerEvents: 'box-none' },
  closing: { pointerEvents: 'none' },
})

const scrimStyles = StyleSheet.create({
  dialog: { ...StyleSheet.absoluteFill, backgroundColor: color.scrim },
  menu: { ...StyleSheet.absoluteFill, backgroundColor: color.menuScrim },
})
