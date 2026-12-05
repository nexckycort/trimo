import { Pressable, Text, View } from 'react-native'
import { Spacing } from '@/constants/theme'
import { createStyles } from '@/theme/use-theme'

export function FilterOption({
  label,
  selected,
  disabled = false,
  onPress,
  children,
}: {
  label: string
  selected: boolean
  disabled?: boolean
  onPress: () => void
  children: React.ReactNode
}) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={styles.option}
    >
      <View style={[styles.swatch, selected && styles.selected]}>
        {children}
      </View>
      <Text
        style={[styles.label, selected && styles.selectedLabel]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  )
}

const useStyles = createStyles((colors) => ({
  option: { alignItems: 'center', gap: Spacing.xs, width: 64 },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.muted,
  },
  selected: { borderColor: colors.primary },
  label: { color: colors.mutedForeground, fontSize: 11 },
  selectedLabel: { color: colors.foreground },
}))
