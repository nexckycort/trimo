import { Spacing } from '@trimo/theme'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import * as Updates from 'expo-updates'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { reportAndReturn } from '@/lib/nexo'
import { createStyles, useColors } from '@/theme/use-theme'
import { useSettingsRowStyle } from './settings-row-style'
import { SettingsSection, SettingsSeparator } from './settings-rows'
import { checkForUpdates } from './update-check'

const copy = strings.settings.updates

export function UpdateSection() {
  return (
    <SettingsSection>
      <UpdateRow
        symbol={ACTIVE}
        label={copy.active}
        hint={
          Updates.isEmbeddedLaunch
            ? copy.storeVersion
            : (Updates.updateId ?? copy.unknown)
        }
      />
      <SettingsSeparator />
      {Updates.isEnabled ? (
        <CheckRow />
      ) : (
        <UpdateRow symbol={CHECK} label={copy.disabled} />
      )}
    </SettingsSection>
  )
}

function CheckRow() {
  const row = useSettingsRowStyle()
  const { isUpdatePending, isChecking, isDownloading } = Updates.useUpdates()
  const [status, setStatus] = useState<Status>('idle')
  if (isUpdatePending || status === 'pending')
    return (
      <UpdateRow
        symbol={PENDING}
        label={copy.pending}
        hint={copy.pendingHint}
      />
    )
  const downloading = isDownloading || status === 'downloading'
  const busy = downloading || isChecking || status === 'checking'
  const check = async () => {
    setStatus('checking')
    setStatus(
      await checkForUpdates(Updates, () => setStatus('downloading')).catch(
        reportAndReturn('settings.updates', 'failed' as const)
      )
    )
  }
  return (
    <Pressable
      testID='settings-update'
      accessibilityRole='button'
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={() => void check()}
      android_ripple={row.ripple}
      style={row.style}
    >
      <UpdateRowContent
        symbol={CHECK}
        label={
          downloading ? copy.downloading : busy ? copy.checking : copy.check
        }
        hint={busy ? undefined : hintOf(status)}
      />
    </Pressable>
  )
}

type Status =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'pending'
  | 'current'
  | 'failed'

const hintOf = (status: Status) => {
  if (status === 'current') return copy.current
  return status === 'failed' ? copy.failed : undefined
}

type RowContent = {
  symbol: SymbolViewProps['name']
  label: string
  hint?: string
}

function UpdateRow(content: RowContent) {
  const row = useSettingsRowStyle()
  return (
    <View accessible style={row.row}>
      <UpdateRowContent {...content} />
    </View>
  )
}

function UpdateRowContent({ symbol, label, hint }: RowContent) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <>
      <SymbolView name={symbol} size={24} tintColor={colors.foreground} />
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        {hint ? (
          <Text accessibilityLiveRegion='polite' style={styles.hint}>
            {hint}
          </Text>
        ) : null}
      </View>
    </>
  )
}

const ACTIVE = {
  ios: 'info.circle',
  android: 'info',
  web: 'info',
} as const

const CHECK = {
  ios: 'arrow.clockwise',
  android: 'refresh',
  web: 'refresh',
} as const

const PENDING = {
  ios: 'checkmark.circle',
  android: 'check_circle',
  web: 'check_circle',
} as const

const useStyles = createStyles((colors) => ({
  text: { flex: 1, gap: Spacing.xs, paddingVertical: Spacing.md },
  label: { color: colors.foreground, fontSize: 17 },
  hint: { color: colors.mutedForeground, fontSize: 13 },
}))
