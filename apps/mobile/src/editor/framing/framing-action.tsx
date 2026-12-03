import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Platform, Pressable, StyleSheet, Text } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'

export function FramingAction({
  label,
  symbol,
  onPress,
}: {
  label: string
  symbol: SymbolViewProps['name']
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      android_ripple={RIPPLE}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        pressed && Platform.OS === 'ios' ? styles.pressed : null,
      ]}
    >
      <SymbolView name={symbol} size={22} tintColor={Colors.text} />
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  )
}

const RIPPLE = { color: 'rgba(255, 255, 255, 0.12)', borderless: true }

const styles = StyleSheet.create({
  action: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  pressed: { backgroundColor: Colors.surfaceRaised },
  label: { color: Colors.textSecondary, fontSize: 11 },
})
