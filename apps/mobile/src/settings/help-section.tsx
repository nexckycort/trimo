import { Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/i18n/strings'
import { nexo, setErrorReports } from '@/lib/nexo'
import { createStyles, useColors } from '@/theme/use-theme'
import { useSettingsRowStyle } from './settings-row-style'
import {
  SettingsRoute,
  SettingsSection,
  SettingsSeparator,
} from './settings-rows'

const copy = strings.feedback

export function HelpSection() {
  return (
    <SettingsSection title={copy.section}>
      <SettingsRoute
        testID='settings-suggest'
        label={copy.suggest}
        href={{ pathname: '/feedback', params: { kind: 'idea' } }}
        symbol={{ ios: 'lightbulb', android: 'lightbulb', web: 'lightbulb' }}
      />
      <SettingsSeparator />
      <SettingsRoute
        testID='settings-report'
        label={copy.report}
        href={{ pathname: '/feedback', params: { kind: 'bug' } }}
        symbol={{ ios: 'ladybug', android: 'bug_report', web: 'bug_report' }}
      />
      <SettingsSeparator />
      <ErrorReportsRow />
    </SettingsSection>
  )
}

function ErrorReportsRow() {
  const [enabled, setEnabled] = useState(nexo.isErrorReportingEnabled)
  const row = useSettingsRowStyle()
  const styles = useStyles()
  const colors = useColors()
  return (
    <View style={[row.row, styles.row]}>
      <SymbolView
        name={{
          ios: 'exclamationmark.bubble',
          android: 'report',
          web: 'report',
        }}
        size={24}
        tintColor={colors.foreground}
      />
      <View style={styles.text}>
        <Text style={styles.label}>{copy.errorReports}</Text>
        <Text style={styles.hint}>{copy.errorReportsHint}</Text>
      </View>
      <Switch
        checked={enabled}
        accessibilityLabel={copy.errorReports}
        onCheckedChange={(next) => {
          setEnabled(next)
          void setErrorReports(next)
        }}
      />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  row: { paddingVertical: Spacing.md },
  text: { flex: 1, gap: Spacing.xs },
  label: { color: colors.foreground, fontSize: 17 },
  hint: { color: colors.mutedForeground, fontSize: 13 },
}))
