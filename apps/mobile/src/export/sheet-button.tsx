import { Pressable, Text } from 'react-native'
import { Spacing } from '@/constants/theme'
import { createStyles, useColors } from '@/theme/use-theme'

type SheetButtonProps = { label: string; onPress: () => void }

export function PrimaryButton({ label, onPress }: SheetButtonProps) {
  const colors = useColors()
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={{ color: colors.primaryForeground }}
      style={[styles.button, styles.primary]}
    >
      <Text style={[styles.label, styles.primaryLabel]}>{label}</Text>
    </Pressable>
  )
}

export function SecondaryButton({ label, onPress }: SheetButtonProps) {
  const colors = useColors()
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={{ color: colors.border }}
      style={[styles.button, styles.secondary]}
    >
      <Text style={[styles.label, styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  )
}

const useStyles = createStyles((colors) => ({
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
    borderRadius: 12,
    overflow: 'hidden',
  },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.muted },
  label: { fontSize: 16, fontWeight: '600' },
  primaryLabel: { color: colors.primaryForeground },
  secondaryLabel: { color: colors.foreground },
}))
