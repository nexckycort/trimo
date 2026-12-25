import {
  type ComponentProps,
  createContext,
  type ReactNode,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'
import {
  AccessibilityInfo,
  BackHandler,
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { createStyles } from '@/theme/use-theme'
import { Button } from './button'
import { Overlay } from './overlay'
import { DISMISS, sheetDragOffset, sheetSnapIndex } from './sheet-snap'
import { motion, radius, space } from './tokens'
import { useKeyboardLift } from './use-keyboard-lift'
import { type Presence, usePresence } from './use-presence'

type SheetContextValue = {
  open: boolean
  onOpenChange: (open: boolean) => void
  modal: boolean
}

const SheetContext = createContext<SheetContextValue | null>(null)

export function Sheet({
  open,
  onOpenChange,
  modal = true,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  modal?: boolean
  children: ReactNode
}) {
  return (
    <SheetContext value={{ open, onOpenChange, modal }}>
      {children}
    </SheetContext>
  )
}

function useSheet() {
  const sheet = use(SheetContext)
  if (!sheet) throw new Error('Sheet parts must be rendered inside Sheet')
  return sheet
}

const GESTURE_CLEARANCE = 48
const SHORT_WINDOW_CLEARANCE = 32
const SHORT_WINDOW_HEIGHT = 700

type SheetDragValue = {
  snap: SharedValue<number>
  drag: SharedValue<number>
  snapPoints: readonly number[] | undefined
  onRest: (index: number) => void
  onDismiss: () => void
}

const SheetDragContext = createContext<SheetDragValue | null>(null)

export function SheetContent({
  snapPoints,
  maxHeight,
  children,
}: {
  side?: 'bottom'
  snapPoints?: readonly number[]
  maxHeight?: number
  children: ReactNode
}) {
  const styles = useStyles()
  const sheet = useSheet()
  const { open, onOpenChange, modal } = sheet
  const presence = usePresence(open)
  const close = () => onOpenChange(false)

  const onBack = useEffectEvent(() => {
    if (modal || !open) return false
    onOpenChange(false)
    return true
  })

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () =>
      onBack()
    )
    return () => subscription.remove()
  }, [])

  if (!presence.mounted) return null
  const panel = (
    <SheetPanel
      open={open}
      presence={presence}
      snapPoints={snapPoints}
      maxHeight={maxHeight}
      onDismiss={close}
    >
      {children}
    </SheetPanel>
  )
  if (!modal)
    return (
      <View
        style={[StyleSheet.absoluteFill, open ? styles.open : styles.closing]}
      >
        {panel}
      </View>
    )
  return (
    <Overlay
      open={open}
      progress={presence.progress}
      scrim='dialog'
      onRequestClose={close}
      onBackdropPress={close}
    >
      <SheetContext value={sheet}>{panel}</SheetContext>
    </Overlay>
  )
}

export function useSheetClearance() {
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  if (insets.bottom === 0) return 0
  return Math.max(
    insets.bottom,
    window.height < SHORT_WINDOW_HEIGHT
      ? SHORT_WINDOW_CLEARANCE
      : GESTURE_CLEARANCE
  )
}

function SheetPanel({
  open,
  presence,
  snapPoints,
  maxHeight,
  onDismiss,
  children,
}: {
  open: boolean
  presence: Presence
  snapPoints: readonly number[] | undefined
  maxHeight: number | undefined
  onDismiss: () => void
  children: ReactNode
}) {
  const styles = useStyles()
  const ref = useRef<HostInstance>(null)
  const insets = useSafeAreaInsets()
  const { progress, reduceMotion } = presence
  const height = useSharedValue(0)
  const snap = useSharedValue(snapPoints?.[0] ?? 0)
  const drag = useSharedValue(0)
  const [rest, setRest] = useState(0)
  const lift = useKeyboardLift(ref)
  const window = useWindowDimensions()
  const bottom = useSheetClearance()
  const highest = window.height - insets.top

  useEffect(() => {
    if (ref.current)
      AccessibilityInfo.sendAccessibilityEvent(ref.current, 'focus')
  }, [])

  useEffect(() => {
    if (open) drag.set(withTiming(0, { duration: motion.enterMs }))
  }, [open, drag])

  const animatedStyle = useAnimatedStyle(() => {
    const full = Math.min(snap.get() + bottom, height.get())
    const shown = reduceMotion ? full : full * progress.get()
    const lifted = Math.min(
      Math.max(0, lift.get() - bottom),
      Math.max(0, highest - full)
    )
    return {
      opacity: height.get() === 0 ? 0 : reduceMotion ? progress.get() : 1,
      transform: [{ translateY: height.get() - shown + drag.get() - lifted }],
    }
  })

  return (
    <SheetDragContext
      value={{ snap, drag, snapPoints, onRest: setRest, onDismiss }}
    >
      <Animated.View
        ref={ref}
        onAccessibilityEscape={onDismiss}
        onLayout={(event) => {
          const measured = event.nativeEvent.layout.height
          height.set(measured)
          if (!snapPoints) snap.set(measured - bottom)
        }}
        style={[
          styles.panel,
          snapPoints ? { height: Math.max(...snapPoints) + bottom } : null,
          { paddingBottom: bottom },
          animatedStyle,
        ]}
      >
        <View
          style={[styles.content, { height: snapPoints?.[rest], maxHeight }]}
        >
          <SheetGrabber />
          {children}
        </View>
      </Animated.View>
    </SheetDragContext>
  )
}

function useSheetDrag() {
  const sheetDrag = use(SheetDragContext)
  if (!sheetDrag)
    throw new Error('Sheet parts must be rendered inside SheetContent')
  const { snap, drag, snapPoints, onRest, onDismiss } = sheetDrag
  return usePanGesture({
    activeOffsetY: [-6, 6],
    failOffsetX: [-16, 16],
    onActivate: () => {
      if (snapPoints) scheduleOnRN(onRest, snapPoints.length - 1)
    },
    onUpdate: (event) => {
      const points = snapPoints ?? [snap.get()]
      drag.set(
        sheetDragOffset(
          event.translationY,
          snap.get(),
          points[points.length - 1] ?? 0
        )
      )
    },
    onDeactivate: (event) => {
      const points = snapPoints ?? [snap.get()]
      const visible = snap.get() - drag.get()
      const index = sheetSnapIndex(visible, event.velocityY, points)
      if (index === DISMISS) {
        scheduleOnRN(onDismiss)
        return
      }
      snap.set(visible)
      drag.set(0)
      snap.set(
        withTiming(
          points[index] ?? visible,
          { duration: motion.enterMs, easing: Easing.out(Easing.cubic) },
          (finished) => {
            if (finished) scheduleOnRN(onRest, index)
          }
        )
      )
    },
  })
}

function SheetGrabber() {
  const styles = useStyles()
  const gesture = useSheetDrag()
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible={false}
        importantForAccessibility='no-hide-descendants'
        style={styles.grabberArea}
      >
        <View style={styles.grabber} />
      </View>
    </GestureDetector>
  )
}

export function SheetHeader({ children }: { children: ReactNode }) {
  const styles = useStyles()
  const gesture = useSheetDrag()
  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.header}>{children}</View>
    </GestureDetector>
  )
}

export function SheetTitle({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return (
    <Text accessibilityRole='header' numberOfLines={1} style={styles.title}>
      {children}
    </Text>
  )
}

export function SheetDescription({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return <Text style={styles.description}>{children}</Text>
}

export function SheetFooter({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return <View style={styles.footer}>{children}</View>
}

export function SheetClose({
  variant = 'ghost',
  size = 'icon',
  onPress,
  ...props
}: Omit<ComponentProps<typeof Button>, 'onPress'> & { onPress?: () => void }) {
  const { onOpenChange } = useSheet()
  return (
    <Button
      variant={variant}
      size={size}
      onPress={() => {
        onPress?.()
        onOpenChange(false)
      }}
      {...props}
    />
  )
}

const useStyles = createStyles((colors) => ({
  open: { pointerEvents: 'box-none' },
  closing: { pointerEvents: 'none' },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '100%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderCurve: 'continuous',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  content: { flexShrink: 1 },
  grabberArea: {
    alignItems: 'center',
    justifyContent: 'center',
    height: space.lg + space.xs,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  header: {
    gap: space.xs,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  title: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 22,
    color: colors.foreground,
  },
  description: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.mutedForeground,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: space.sm,
    padding: space.lg,
  },
}))
