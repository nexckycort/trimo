import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import type { ReactNode } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { SETTINGS_RIPPLE, settingsRowStyle } from './settings-row-style'

export function SettingsSection({
  title,
  children,
}: {
  title?: string
  children: ReactNode
}) {
  return (
    <View style={styles.section}>
      {title ? (
        <Text accessibilityRole='header' style={styles.sectionTitle}>
          {title}
        </Text>
      ) : null}
      <View style={styles.group}>{children}</View>
    </View>
  )
}

export function SettingsSeparator() {
  return <View importantForAccessibility='no' style={styles.separator} />
}

export function SettingsLink({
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
      accessibilityLabel={label}
      onPress={() => void Linking.openURL(url)}
      android_ripple={SETTINGS_RIPPLE}
      style={settingsRowStyle}
    >
      <SettingsRowContent symbol={symbol} label={label} />
    </Pressable>
  )
}

export function SettingsRowContent({
  symbol,
  label,
  value,
}: {
  symbol: SymbolViewProps['name']
  label: string
  value?: string
}) {
  return (
    <>
      <SymbolView name={symbol} size={24} tintColor={Colors.text} />
      <Text style={styles.label}>{label}</Text>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      <SymbolView
        name={CHEVRON}
        size={16}
        weight='semibold'
        tintColor={Colors.textSecondary}
      />
    </>
  )
}

const CHEVRON = {
  ios: 'chevron.right',
  android: 'chevron_right',
  web: 'chevron_right',
} as const

const styles = StyleSheet.create({
  section: { gap: Spacing.md },
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: 17,
    fontWeight: '700',
    paddingHorizontal: Spacing.lg,
  },
  group: {
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  label: { flex: 1, color: Colors.text, fontSize: 17 },
  value: { color: Colors.textSecondary, fontSize: 16 },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: Spacing.lg + Spacing.xs,
    backgroundColor: Colors.border,
  },
})
