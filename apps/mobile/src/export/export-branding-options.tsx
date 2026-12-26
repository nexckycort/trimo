import { WATERMARK_EDGES, WATERMARK_SIDES } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useExportSettings } from './export-settings'

const copy = strings.export

export function WatermarkOption() {
  const styles = useStyles()
  const { state, actions } = useExportSettings()
  const { side, edge } = state.settings.watermarkPlace
  return (
    <View style={styles.group}>
      <BrandingSwitch
        label={copy.watermark}
        hint={copy.watermarkHint}
        checked={state.settings.watermark}
        onChange={(watermark) => actions.prefer({ watermark })}
      />
      {state.settings.watermark ? (
        <View style={styles.places}>
          <PlaceToggle
            label={copy.watermarkEdge}
            value={edge}
            options={WATERMARK_EDGES}
            onChange={(watermarkEdge) => actions.prefer({ watermarkEdge })}
          />
          <PlaceToggle
            label={copy.watermarkSide}
            value={side}
            options={WATERMARK_SIDES}
            onChange={(watermarkSide) => actions.prefer({ watermarkSide })}
          />
        </View>
      ) : null}
    </View>
  )
}

function PlaceToggle<T extends keyof typeof copy.watermarkPlaces>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly T[]
  onChange: (value: T) => void
}) {
  return (
    <ToggleGroup
      type='single'
      value={value}
      accessibilityLabel={label}
      onValueChange={(next) => {
        const chosen = options.find((option) => option === next)
        if (chosen) onChange(chosen)
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option}
          value={option}
          accessibilityLabel={copy.watermarkPlaces[option]}
        >
          <ToggleGroupItemText>
            {copy.watermarkPlaces[option]}
          </ToggleGroupItemText>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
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
  group: { gap: Spacing.sm },
  places: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  text: { flex: 1, gap: 2 },
  hint: { color: colors.mutedForeground, fontSize: 13 },
}))
