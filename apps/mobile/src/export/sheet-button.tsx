import { Pressable, StyleSheet, Text } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'

type SheetButtonProps = { label: string; onPress: () => void }

export function PrimaryButton({ label, onPress }: SheetButtonProps) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={PRIMARY_RIPPLE}
      style={[styles.button, styles.primary]}
    >
      <Text style={[styles.label, styles.primaryLabel]}>{label}</Text>
    </Pressable>
  )
}

export function SecondaryButton({ label, onPress }: SheetButtonProps) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={SECONDARY_RIPPLE}
      style={[styles.button, styles.secondary]}
    >
      <Text style={[styles.label, styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  )
}

const PRIMARY_RIPPLE = { color: Colors.onPrimary }
const SECONDARY_RIPPLE = { color: Colors.border }

const styles = StyleSheet.create({
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
    borderRadius: 12,
    overflow: 'hidden',
  },
  primary: { backgroundColor: Colors.primary },
  secondary: { backgroundColor: Colors.surfaceRaised },
  label: { fontSize: 16, fontWeight: '600' },
  primaryLabel: { color: Colors.onPrimary },
  secondaryLabel: { color: Colors.text },
})
