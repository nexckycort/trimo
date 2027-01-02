import { type ReactNode } from 'react'
import { KeyboardAvoidingView, StyleSheet } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { useBackPress } from '@/components/ui/use-back-press'
import { createStyles } from '@/theme/use-theme'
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

  useBackPress(onRequestClose)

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
  panel: { flex: 1, backgroundColor: colors.background },
}))
