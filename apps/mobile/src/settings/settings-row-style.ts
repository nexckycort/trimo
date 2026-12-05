import { type PressableStateCallbackType, StyleSheet } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'

export const settingsRowStyle = ({ pressed }: PressableStateCallbackType) => [
  styles.row,
  pressed ? styles.pressed : null,
]

export const SETTINGS_RIPPLE = { color: Colors.border }

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    minHeight: 60,
    paddingHorizontal: Spacing.lg + Spacing.xs,
  },
  pressed: { backgroundColor: Colors.surfaceRaised },
})
