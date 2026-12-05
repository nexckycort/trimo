import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { createContext, type ReactNode, type Ref, use } from 'react'
import {
  Platform,
  Pressable,
  type PressableProps,
  StyleSheet,
  Text,
  type HostInstance,
} from 'react-native'
import { createStyles, useColors } from '@/theme/use-theme'
import { font, MIN_TOUCH, radius, space } from './tokens'

export type ButtonVariant =
  | 'default'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive'

export type ButtonSize = 'sm' | 'default' | 'lg' | 'icon'

type ButtonContextValue = {
  variant: ButtonVariant
  size: ButtonSize
  disabled: boolean
}

const ButtonContext = createContext<ButtonContextValue>({
  variant: 'default',
  size: 'default',
  disabled: false,
})

export function Button({
  variant = 'default',
  size = 'default',
  disabled = false,
  style,
  children,
  ref,
  ...props
}: Omit<PressableProps, 'children' | 'style'> & {
  variant?: ButtonVariant
  size?: ButtonSize
  disabled?: boolean
  style?: PressableProps['style']
  children: ReactNode
  ref?: Ref<HostInstance>
}) {
  const styles = useStyles()
  const variants = useVariantStyles()
  const pressedStyles = usePressedStyles()
  const colors = useColors()
  return (
    <ButtonContext value={{ variant, size, disabled }}>
      <Pressable
        ref={ref}
        accessibilityRole='button'
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={size === 'sm' ? (MIN_TOUCH - SMALL_HEIGHT) / 2 : undefined}
        android_ripple={{
          color:
            variant === 'default' || variant === 'destructive'
              ? colors.rippleOnPrimary
              : colors.ripple,
        }}
        style={(state) => [
          styles.base,
          sizeStyles[size],
          variants[variant],
          state.pressed && Platform.OS === 'ios'
            ? pressedStyles[variant]
            : null,
          disabled ? styles.disabled : null,
          typeof style === 'function' ? style(state) : style,
        ]}
        {...props}
      >
        {children}
      </Pressable>
    </ButtonContext>
  )
}

export function ButtonText({ children }: { children: ReactNode }) {
  const styles = useStyles()
  const textStyles = useTextStyles()
  const { variant, size } = use(ButtonContext)
  return (
    <Text
      numberOfLines={1}
      style={[
        styles.text,
        textStyles[variant],
        size === 'sm' ? styles.small : null,
      ]}
    >
      {children}
    </Text>
  )
}

export function ButtonIcon({ name }: { name: SymbolViewProps['name'] }) {
  const { variant, size } = use(ButtonContext)
  const textStyles = useTextStyles()
  return (
    <SymbolView
      name={name}
      size={size === 'sm' ? 16 : 20}
      weight='semibold'
      tintColor={textStyles[variant].color}
    />
  )
}

const SMALL_HEIGHT = 36

const useStyles = createStyles(() => ({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  disabled: { opacity: 0.4 },
  text: font.button,
  small: { fontSize: 14 },
}))

const sizeStyles = StyleSheet.create({
  sm: {
    minHeight: SMALL_HEIGHT,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
  },
  default: { minHeight: MIN_TOUCH, paddingHorizontal: space.lg },
  lg: { minHeight: 52, paddingHorizontal: space.xl },
  icon: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radius.full },
})

const useVariantStyles = createStyles((colors) => ({
  default: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.muted },
  outline: { borderWidth: 1, borderColor: colors.border },
  ghost: {},
  destructive: { backgroundColor: colors.destructive },
}))

const usePressedStyles = createStyles((colors) => ({
  default: { opacity: 0.85 },
  secondary: { backgroundColor: colors.border },
  outline: { backgroundColor: colors.pressed },
  ghost: { backgroundColor: colors.pressed },
  destructive: { opacity: 0.85 },
}))

const useTextStyles = createStyles((colors) => ({
  default: { color: colors.primaryForeground },
  secondary: { color: colors.foreground },
  outline: { color: colors.foreground },
  ghost: { color: colors.foreground },
  destructive: { color: colors.destructiveForeground },
}))
