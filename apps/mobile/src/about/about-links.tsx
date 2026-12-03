import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'

export function AboutLinks({ children }: { children: React.ReactNode }) {
  return <View style={styles.group}>{children}</View>
}

export function AboutSeparator() {
  return <View style={styles.separator} />
}

export function AboutLink({
  label,
  url,
  symbol,
}: {
  label: string
  url: string
  symbol: SymbolViewProps['name']
}) {
  return (
    <Pressable
      accessibilityRole='link'
      onPress={() => void Linking.openURL(url)}
      android_ripple={RIPPLE}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
    >
      <SymbolView name={symbol} size={20} tintColor={Colors.primary} />
      <Text style={styles.label}>{label}</Text>
      <SymbolView
        name={{
          ios: 'chevron.right',
          android: 'chevron_right',
          web: 'chevron_right',
        }}
        size={14}
        weight='semibold'
        tintColor={Colors.textSecondary}
      />
    </Pressable>
  )
}

const RIPPLE = { color: Colors.border }

const styles = StyleSheet.create({
  group: {
    marginHorizontal: Spacing.lg,
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
  },
  pressed: { backgroundColor: Colors.surfaceRaised },
  label: { flex: 1, color: Colors.text, fontSize: 16 },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.lg + 20 + Spacing.md,
    backgroundColor: Colors.border,
  },
})
