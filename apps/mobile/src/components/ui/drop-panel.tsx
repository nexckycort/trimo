import { type ReactNode, useEffect } from 'react'
import {
  BackHandler,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { createStyles } from '@/theme/use-theme'
import { radius } from './tokens'
import { type Presence, usePresence } from './use-presence'

export function DropPanel({
  open,
  onRequestClose,
  children,
}: {
  open: boolean
  onRequestClose: () => void
  children: ReactNode
}) {
  const presence = usePresence(open)
  if (!presence.mounted) return null
  return (
    <DropPanelSurface
      open={open}
      presence={presence}
      onRequestClose={onRequestClose}
    >
      {children}
    </DropPanelSurface>
  )
}

function DropPanelSurface({
  open,
  presence,
  onRequestClose,
  children,
}: {
  open: boolean
  presence: Presence
  onRequestClose: () => void
  children: ReactNode
}) {
  const styles = useStyles()
  const height = useSharedValue(0)
  const { progress, reduceMotion } = presence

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

  const scrim = useAnimatedStyle(() => ({ opacity: progress.get() }))
  const panel = useAnimatedStyle(() => ({
    opacity: reduceMotion ? progress.get() : height.get() > 0 ? 1 : 0,
    transform: [
      { translateY: reduceMotion ? 0 : (progress.get() - 1) * height.get() },
    ],
  }))

  return (
    <KeyboardAvoidingView
      behavior='padding'
      style={[styles.root, open ? styles.open : styles.closing]}
    >
      <Animated.View style={[styles.scrim, scrim]}>
        <Pressable
          accessible={false}
          importantForAccessibility='no'
          onPress={onRequestClose}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        onLayout={(event) => height.set(event.nativeEvent.layout.height)}
        style={[styles.panel, panel]}
      >
        {children}
      </Animated.View>
    </KeyboardAvoidingView>
  )
}

const useStyles = createStyles((colors) => ({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  open: { pointerEvents: 'box-none' },
  closing: { pointerEvents: 'none' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  panel: {
    maxHeight: '100%',
    overflow: 'hidden',
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.background,
  },
}))
