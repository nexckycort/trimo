import { use, useRef, useState } from 'react'
import {
  Platform,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native'
import { createStyles, ThemeContext, useColors } from '@/theme/use-theme'
import { font, MIN_TOUCH, radius, space } from './tokens'

export function Input({ style, onFocus, onBlur, ...props }: TextInputProps) {
  const styles = useStyles()
  const colors = useColors()
  const input = useRef<TextInputInstance>(null)
  const [focused, setFocused] = useState(false)
  return (
    <TextInput
      ref={input}
      cursorColor={colors.tint}
      selectionColor={colors.tint}
      placeholderTextColor={colors.mutedForeground}
      keyboardAppearance={use(ThemeContext)}
      onFocus={(event) => {
        setFocused(true)
        // React Native on iOS only honors selectTextOnFocus for a focus() call, not for autoFocus or a tap.
        if (Platform.OS === 'ios' && props.selectTextOnFocus)
          input.current?.setSelection(0, props.value?.length ?? 0)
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
  focused: { borderColor: colors.tint },
}))
