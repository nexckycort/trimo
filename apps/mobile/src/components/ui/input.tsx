import { type Ref, useState } from 'react'
import {
  StyleSheet,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native'
import { color, font, MIN_TOUCH, radius, space } from './tokens'

export function Input({
  style,
  onFocus,
  onBlur,
  ref,
  ...props
}: TextInputProps & { ref?: Ref<TextInputInstance> }) {
  const [focused, setFocused] = useState(false)
  return (
    <TextInput
      ref={ref}
      cursorColor={color.primary}
      selectionColor={color.primary}
      placeholderTextColor={color.mutedForeground}
      keyboardAppearance='dark'
      onFocus={(event) => {
        setFocused(true)
        onFocus?.(event)
      }}
      onBlur={(event) => {
        setFocused(false)
        onBlur?.(event)
      }}
      style={[styles.input, focused ? styles.focused : null, style]}
      {...props}
    />
  )
}

const styles = StyleSheet.create({
  input: {
    ...font.body,
    fontSize: 16,
    minHeight: MIN_TOUCH + 4,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.background,
    color: color.foreground,
  },
  focused: { borderColor: color.primary },
})
