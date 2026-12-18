import { createContext, type ReactNode, use, useEffect, useRef } from 'react'
import {
  AccessibilityInfo,
  type HostInstance,
  KeyboardAvoidingView,
  type AccessibilityRole,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import Animated, {
  interpolate,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { createStyles } from '@/theme/use-theme'
import { Overlay } from './overlay'
import { font, motion, radius, space } from './tokens'
import { type Presence, usePresence } from './use-presence'

type DialogContextValue = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const DialogContext = createContext<DialogContextValue | null>(null)

export function Dialog({
  open,
  onOpenChange,
  children,
}: DialogContextValue & { children: ReactNode }) {
  return (
    <DialogContext value={{ open, onOpenChange }}>{children}</DialogContext>
  )
}

function useDialog() {
  const dialog = use(DialogContext)
  if (!dialog) throw new Error('Dialog parts must be rendered inside Dialog')
  return dialog
}

export function DialogContent({ children }: { children: ReactNode }) {
  const { open, onOpenChange } = useDialog()
  const close = () => onOpenChange(false)
  return (
    <DialogSurface open={open} onRequestClose={close} onBackdropPress={close}>
      {children}
    </DialogSurface>
  )
}

export function DialogSurface({
  open,
  accessibilityRole,
  onRequestClose,
  onBackdropPress,
  children,
}: {
  open: boolean
  accessibilityRole?: AccessibilityRole
  onRequestClose: () => void
  onBackdropPress?: () => void
  children: ReactNode
}) {
  const styles = useStyles()
  const presence = usePresence(open)
  if (!presence.mounted) return null
  return (
    <Overlay
      open={open}
      progress={presence.progress}
      scrim='dialog'
      onRequestClose={onRequestClose}
      onBackdropPress={onBackdropPress}
    >
      <KeyboardAvoidingView behavior='padding' style={styles.center}>
        <DialogCard presence={presence} accessibilityRole={accessibilityRole}>
          {children}
        </DialogCard>
      </KeyboardAvoidingView>
    </Overlay>
  )
}

function DialogCard({
  presence,
  accessibilityRole,
  children,
}: {
  presence: Presence
  accessibilityRole?: AccessibilityRole
  children: ReactNode
}) {
  const styles = useStyles()
  const ref = useRef<HostInstance>(null)
  const { progress, reduceMotion } = presence

  useEffect(() => {
    if (ref.current)
      AccessibilityInfo.sendAccessibilityEvent(ref.current, 'focus')
  }, [])

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [
      {
        scale: reduceMotion
          ? 1
          : interpolate(progress.get(), [0, 1], [motion.scale, 1]),
      },
    ],
  }))

  return (
    <Animated.View
      ref={ref}
      accessibilityRole={accessibilityRole}
      style={[styles.card, animatedStyle]}
    >
      {children}
    </Animated.View>
  )
}

export function DialogHeader({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return <View style={styles.header}>{children}</View>
}

export function DialogTitle({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return (
    <Text accessibilityRole='header' style={styles.title}>
      {children}
    </Text>
  )
}

export function DialogDescription({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return <Text style={styles.description}>{children}</Text>
}

export function DialogFooter({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return <View style={styles.footer}>{children}</View>
}

const useStyles = createStyles((colors) => ({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: space.xl,
    pointerEvents: 'box-none',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    flexShrink: 1,
    gap: space.xl,
    padding: space.xl,
    borderRadius: radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.popover,
    boxShadow: `0 12px 32px ${colors.shadow}`,
  },
  header: { gap: space.sm },
  title: { ...font.title, color: colors.foreground },
  description: { ...font.body, color: colors.mutedForeground },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
}))
