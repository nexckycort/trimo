import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Platform, Pressable, Text } from 'react-native'
import { Spacing } from '@/constants/theme'
import { createStyles, useColors } from '@/theme/use-theme'

export function FramingAction({
  label,
  symbol,
  onPress,
}: {
  label: string
  symbol: SymbolViewProps['name']
  onPress: () => void
}) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      android_ripple={{ color: colors.ripple, borderless: true }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        pressed && Platform.OS === 'ios' ? styles.pressed : null,
      ]}
    >
      <SymbolView name={symbol} size={22} tintColor={colors.foreground} />
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  )
}

const useStyles = createStyles((colors) => ({
  action: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  pressed: { backgroundColor: colors.muted },
  label: { color: colors.mutedForeground, fontSize: 11 },
}))
