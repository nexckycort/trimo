import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useExportSettings } from './export-settings'

const copy = strings.export

export function WatermarkOption() {
  const { state, actions } = useExportSettings()
  return (
    <BrandingSwitch
      label={copy.watermark}
      hint={copy.watermarkHint}
      checked={state.settings.watermark}
      onChange={(watermark) => actions.prefer({ watermark })}
    />
  )
}

export function OutroOption() {
  const { state, actions } = useExportSettings()
  return (
    <BrandingSwitch
      label={copy.outro}
      hint={copy.outroHint}
      checked={state.settings.outro}
      onChange={(outro) => actions.prefer({ outro })}
    />
  )
}

function BrandingSwitch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const styles = useStyles()
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Label>{label}</Label>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Switch
        checked={checked}
        accessibilityLabel={label}
        onCheckedChange={onChange}
      />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  text: { flex: 1, gap: 2 },
  hint: { color: colors.mutedForeground, fontSize: 13 },
}))
