import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'

export function EditorToolbar({ children }: { children: React.ReactNode }) {
  return <View style={styles.bar}>{children}</View>
}

export function ToolbarButton({
  label,
  symbol,
  disabled = false,
  onPress,
}: {
  label: string
  symbol: SymbolViewProps['name']
  disabled?: boolean
  onPress: () => void
}) {
  const color = disabled ? Colors.textSecondary : Colors.text
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      android_ripple={RIPPLE}
      style={styles.button}
    >
      <SymbolView name={symbol} size={22} tintColor={color} />
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  )
}

const RIPPLE = { color: Colors.border, borderless: true, radius: 36 }

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  button: { alignItems: 'center', gap: Spacing.xs, minWidth: 64 },
  label: { fontSize: 11 },
})
