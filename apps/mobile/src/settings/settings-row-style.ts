import type { PressableStateCallbackType } from 'react-native'
import { Spacing } from '@/constants/theme'
import { createStyles, useColors } from '@/theme/use-theme'

export const useSettingsRowStyle = () => {
  const styles = useStyles()
  return {
    style: ({ pressed }: PressableStateCallbackType) => [
      styles.row,
      pressed ? styles.pressed : null,
    ],
    ripple: { color: useColors().border },
  }
}

const useStyles = createStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    minHeight: 60,
    paddingHorizontal: Spacing.lg + Spacing.xs,
  },
  pressed: { backgroundColor: colors.muted },
}))
