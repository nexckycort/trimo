import { useState } from 'react'
import { strings } from '@/i18n/strings'
import { nexo, setErrorReports } from '@/lib/nexo'
import {
  SettingsRoute,
  SettingsSection,
  SettingsSeparator,
  SettingsSwitch,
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
  return (
    <SettingsSwitch
      symbol={{
        ios: 'exclamationmark.bubble',
        android: 'report',
        web: 'report',
      }}
      label={copy.errorReports}
      hint={copy.errorReportsHint}
      checked={enabled}
      onCheckedChange={(next) => {
        setEnabled(next)
        void setErrorReports(next)
      }}
    />
  )
}
