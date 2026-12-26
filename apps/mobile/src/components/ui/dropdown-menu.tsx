import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type RefObject,
  use,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  type HostInstance,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  type PressableProps,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { createStyles, useColors } from '@/theme/use-theme'
import { Button } from './button'
import {
  type MenuAlign,
  menuPosition,
  type Rect,
  type Size,
} from './menu-position'
import { Overlay } from './overlay'
import { font, motion, radius, space } from './tokens'
import { type Presence, usePresence } from './use-presence'

type DropdownMenuContextValue = {
  open: boolean
  onOpenChange: (open: boolean) => void
  triggerRef: RefObject<HostInstance | null>
  anchor: Rect | null
}

const DropdownMenuContext = createContext<DropdownMenuContextValue | null>(null)

export function DropdownMenu({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
}: {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const [anchor, setAnchor] = useState<Rect | null>(null)
  const triggerRef = useRef<HostInstance>(null)
  const open = openProp ?? uncontrolledOpen

  useLayoutEffect(() => {
    if (!open) return
    triggerRef.current?.measureInWindow((x, y, width, height) =>
      setAnchor({ x, y, width, height })
    )
  }, [open])

  const setOpen = (next: boolean) => {
    if (openProp === undefined) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }

  return (
    <DropdownMenuContext
      value={{ open, onOpenChange: setOpen, triggerRef, anchor }}
    >
      {children}
    </DropdownMenuContext>
  )
}

function useDropdownMenu() {
  const menu = use(DropdownMenuContext)
  if (!menu)
    throw new Error('DropdownMenu parts must be rendered inside DropdownMenu')
  return menu
}

export function DropdownMenuTrigger({
  children,
  ...props
}: Omit<PressableProps, 'children'> & { children: ReactNode }) {
  const { open, onOpenChange, triggerRef } = useDropdownMenu()
  return (
    <Pressable
      ref={triggerRef}
      accessibilityRole='button'
      accessibilityState={{ expanded: open }}
      onPress={() => onOpenChange(!open)}
      {...props}
    >
      {children}
    </Pressable>
  )
}

export function DropdownMenuButton(
  props: Omit<ComponentProps<typeof Button>, 'ref' | 'onPress'>
) {
  const { open, onOpenChange, triggerRef } = useDropdownMenu()
  return (
    <Button ref={triggerRef} onPress={() => onOpenChange(!open)} {...props} />
  )
}

export function DropdownMenuContent({
  align = 'start',
  sideOffset = space.xs,
  children,
}: {
  align?: MenuAlign
  sideOffset?: number
  children: ReactNode
}) {
  const menu = useDropdownMenu()
  const { open, onOpenChange, anchor } = menu
  const presence = usePresence(open && anchor !== null)
  if (!presence.mounted || !anchor) return null
  const close = () => onOpenChange(false)
  return (
    <Overlay
      open={open}
      progress={presence.progress}
      scrim='menu'
      onRequestClose={close}
      onBackdropPress={close}
    >
      <DropdownMenuContext value={menu}>
        <MenuSurface
          anchor={anchor}
          align={align}
          sideOffset={sideOffset}
          presence={presence}
        >
          {children}
        </MenuSurface>
      </DropdownMenuContext>
    </Overlay>
  )
}

function MenuSurface({
  anchor,
  align,
  sideOffset,
  presence,
  children,
}: {
  anchor: Rect
  align: MenuAlign
  sideOffset: number
  presence: Presence
  children: ReactNode
}) {
  const styles = useStyles()
  const screen = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [size, setSize] = useState<Size | null>(null)
  const { progress, reduceMotion } = presence
  const position = size
    ? menuPosition({
        anchor,
        menu: size,
        screen,
        insets,
        align,
        sideOffset,
        margin: space.sm,
      })
    : null
  const measured = position !== null
  const shift = position?.side === 'top' ? motion.shift : -motion.shift

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: measured ? progress.get() : 0,
    transform: [
      { translateY: reduceMotion ? 0 : (1 - progress.get()) * shift },
    ],
  }))

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    setSize((current) =>
      current?.width === width && current.height === height
        ? current
        : { width, height }
    )
  }

  return (
    <Animated.View
      accessibilityRole='menu'
      onLayout={onLayout}
      style={[
        styles.surface,
        { top: position?.top ?? 0, left: position?.left ?? 0 },
        animatedStyle,
      ]}
    >
      {children}
    </Animated.View>
  )
}

export function DropdownMenuLabel({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return (
    <Text accessibilityRole='header' numberOfLines={1} style={styles.label}>
      {children}
    </Text>
  )
}

type ItemVariant = 'default' | 'destructive'

const ItemContext = createContext<ItemVariant>('default')

export function DropdownMenuItem({
  variant = 'default',
  disabled = false,
  testID,
  onSelect,
  children,
}: {
  variant?: ItemVariant
  disabled?: boolean
  testID?: string
  onSelect?: () => void
  children: ReactNode
}) {
  const pressedStyles = usePressedStyles()
  const styles = useStyles()
  const colors = useColors()
  const { onOpenChange } = useDropdownMenu()
  return (
    <ItemContext value={variant}>
      <Pressable
        testID={testID}
        accessibilityRole='menuitem'
        accessibilityState={{ disabled }}
        disabled={disabled}
        android_ripple={{
          color:
            variant === 'destructive'
              ? colors.destructiveSubtle
              : colors.ripple,
        }}
        onPress={() => {
          onOpenChange(false)
          onSelect?.()
        }}
        style={({ pressed }) => [
          styles.item,
          pressed && Platform.OS === 'ios' ? pressedStyles[variant] : null,
          disabled ? styles.disabled : null,
        ]}
      >
        {children}
      </Pressable>
    </ItemContext>
  )
}

export function DropdownMenuRadioItem({
  checked,
  onSelect,
  children,
}: {
  checked: boolean
  onSelect: () => void
  children: ReactNode
}) {
  const pressedStyles = usePressedStyles()
  const colors = useColors()
  const styles = useStyles()
  const { onOpenChange } = useDropdownMenu()
  return (
    <ItemContext value='default'>
      <Pressable
        accessibilityRole='menuitem'
        accessibilityState={{ checked }}
        android_ripple={{ color: colors.ripple }}
        onPress={() => {
          onOpenChange(false)
          onSelect()
        }}
        style={({ pressed }) => [
          styles.item,
          pressed && Platform.OS === 'ios' ? pressedStyles.default : null,
        ]}
      >
        {children}
        {checked ? (
          <SymbolView
            name={CHECK_ICON}
            size={18}
            weight='semibold'
            tintColor={colors.tint}
          />
        ) : null}
      </Pressable>
    </ItemContext>
  )
}

const CHECK_ICON = {
  ios: 'checkmark',
  android: 'check',
  web: 'check',
} as const

export function DropdownMenuItemIcon({
  name,
}: {
  name: SymbolViewProps['name']
}) {
  const itemText = useItemText()
  const variant = use(ItemContext)
  return (
    <SymbolView name={name} size={20} tintColor={itemText[variant].color} />
  )
}

export function DropdownMenuItemText({ children }: { children: ReactNode }) {
  const itemText = useItemText()
  const styles = useStyles()
  const variant = use(ItemContext)
  return (
    <Text numberOfLines={1} style={[styles.itemText, itemText[variant]]}>
      {children}
    </Text>
  )
}

export function DropdownMenuSeparator() {
  const styles = useStyles()
  return <View importantForAccessibility='no' style={styles.separator} />
}

const useStyles = createStyles((colors) => ({
  surface: {
    position: 'absolute',
    minWidth: 220,
    maxWidth: 320,
    paddingVertical: space.xs,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.popover,
    boxShadow: `0 12px 32px ${colors.shadow}`,
  },
  label: {
    ...font.label,
    color: colors.mutedForeground,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.xs,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    paddingHorizontal: space.lg,
  },
  itemText: { ...font.body, flex: 1, fontSize: 16 },
  disabled: { opacity: 0.4 },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: space.xs,
    backgroundColor: colors.border,
  },
}))

const usePressedStyles = createStyles((colors) => ({
  default: { backgroundColor: colors.pressed },
  destructive: { backgroundColor: colors.destructiveSubtle },
}))

const useItemText = createStyles((colors) => ({
  default: { color: colors.foreground },
  destructive: { color: colors.destructive },
}))
