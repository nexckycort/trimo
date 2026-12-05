import { type Ref, useState } from 'react'
import {
  TextInput,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native'
import { createStyles, useColors } from '@/theme/use-theme'
import { font, MIN_TOUCH, radius, space } from './tokens'

export function Input({
  style,
  onFocus,
  onBlur,
  ref,
  ...props
}: TextInputProps & { ref?: Ref<TextInputInstance> }) {
  const styles = useStyles()
  const colors = useColors()
  const [focused, setFocused] = useState(false)
  return (
    <TextInput
      ref={ref}
      cursorColor={colors.primary}
      selectionColor={colors.primary}
      placeholderTextColor={colors.mutedForeground}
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

const useStyles = createStyles((colors) => ({
  input: {
    ...font.body,
    fontSize: 16,
    minHeight: MIN_TOUCH + 4,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    color: colors.foreground,
  },
  focused: { borderColor: colors.primary },
}))
