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
import { color, font, MIN_TOUCH, radius, space } from './tokens'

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
  return (
    <ButtonContext value={{ variant, size, disabled }}>
      <Pressable
        ref={ref}
        accessibilityRole='button'
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={size === 'sm' ? (MIN_TOUCH - SMALL_HEIGHT) / 2 : undefined}
        android_ripple={RIPPLES[variant]}
        style={(state) => [
          styles.base,
          sizeStyles[size],
          variantStyles[variant],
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

const SOLID_RIPPLE = { color: 'rgba(255, 255, 255, 0.25)' }
const SUBTLE_RIPPLE = { color: color.ripple }

const RIPPLES = {
  default: SOLID_RIPPLE,
  secondary: SUBTLE_RIPPLE,
  outline: SUBTLE_RIPPLE,
  ghost: SUBTLE_RIPPLE,
  destructive: SOLID_RIPPLE,
}

const styles = StyleSheet.create({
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
})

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

const variantStyles = StyleSheet.create({
  default: { backgroundColor: color.primary },
  secondary: { backgroundColor: color.popover },
  outline: { borderWidth: 1, borderColor: color.border },
  ghost: {},
  destructive: { backgroundColor: color.destructive },
})

const pressedStyles = StyleSheet.create({
  default: { opacity: 0.85 },
  secondary: { backgroundColor: color.border },
  outline: { backgroundColor: color.pressed },
  ghost: { backgroundColor: color.pressed },
  destructive: { opacity: 0.85 },
})

const textStyles = StyleSheet.create({
  default: { color: color.primaryForeground },
  secondary: { color: color.foreground },
  outline: { color: color.foreground },
  ghost: { color: color.foreground },
  destructive: { color: color.destructiveForeground },
})
