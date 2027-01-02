import { Spacing } from '@trimo/theme'
import { type Href, useRouter } from 'expo-router'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import type { ReactNode } from 'react'
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { useSettingsRowStyle } from './settings-row-style'

export function SettingsSection({
  title,
  children,
}: {
  title?: string
  children: ReactNode
}) {
  const styles = useStyles()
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
  const styles = useStyles()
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
  const row = useSettingsRowStyle()
  return (
    <Pressable
      accessibilityRole='link'
      accessibilityLabel={label}
      onPress={() => {
        void Linking.openURL(url).catch(() =>
          Alert.alert(strings.settings.linkFailed, url)
        )
      }}
      android_ripple={row.ripple}
      style={row.style}
    >
      <SettingsRowContent symbol={symbol} label={label} />
    </Pressable>
  )
}

export function SettingsRoute({
  label,
  href,
  symbol,
  testID,
}: {
  label: string
  href: Href
  symbol: SymbolViewProps['name']
  testID?: string
}) {
  const row = useSettingsRowStyle()
  const router = useRouter()
  return (
    <Pressable
      testID={testID}
      accessibilityRole='button'
      accessibilityLabel={label}
      onPress={() => router.push(href)}
      android_ripple={row.ripple}
      style={row.style}
    >
      <SettingsRowContent symbol={symbol} label={label} />
    </Pressable>
  )
}

export function SettingsSwitch({
  symbol,
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  symbol: SymbolViewProps['name']
  label: string
  hint: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const row = useSettingsRowStyle()
  return (
    <View style={[row.row, styles.switchRow]}>
      <SymbolView name={symbol} size={24} tintColor={colors.foreground} />
      <View style={styles.switchText}>
        <Text style={styles.switchLabel}>{label}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Switch
        checked={checked}
        accessibilityLabel={label}
        onCheckedChange={onCheckedChange}
      />
    </View>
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
  const styles = useStyles()
  const colors = useColors()
  return (
    <>
      <SymbolView name={symbol} size={24} tintColor={colors.foreground} />
      <Text style={styles.label}>{label}</Text>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      <SymbolView
        name={CHEVRON}
        size={16}
        weight='semibold'
        tintColor={colors.mutedForeground}
      />
    </>
  )
}

const CHEVRON = {
  ios: 'chevron.right',
  android: 'chevron_right',
  web: 'chevron_right',
} as const

const useStyles = createStyles((colors) => ({
  section: { gap: Spacing.md },
  sectionTitle: {
    color: colors.mutedForeground,
    fontSize: 17,
    fontWeight: '700',
    paddingHorizontal: Spacing.lg,
  },
  group: {
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.card,
  },
  label: { flex: 1, color: colors.foreground, fontSize: 17 },
  switchRow: { paddingVertical: Spacing.md },
  switchText: { flex: 1, gap: Spacing.xs },
  switchLabel: { color: colors.foreground, fontSize: 17 },
  hint: { color: colors.mutedForeground, fontSize: 13 },
  value: { color: colors.mutedForeground, fontSize: 16 },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: Spacing.lg + Spacing.xs,
    backgroundColor: colors.border,
  },
}))
