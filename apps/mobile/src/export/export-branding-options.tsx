import { WATERMARK_EDGES, WATERMARK_SIDES } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { View } from 'react-native'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { ChoiceToggle, SwitchOption } from './export-option'
import { useExportSettings } from './export-settings'

const copy = strings.export

export function WatermarkOption() {
  const styles = useStyles()
  const { state, actions } = useExportSettings()
  const { side, edge } = state.settings.watermarkPlace
  return (
    <View style={styles.group}>
      <SwitchOption
        label={copy.watermark}
        hint={copy.watermarkHint}
        checked={state.settings.watermark}
        onChange={(watermark) => actions.prefer({ watermark })}
      />
      {state.settings.watermark ? (
        <View style={styles.places}>
          <ChoiceToggle
            textOf={(option) => copy.watermarkPlaces[option]}
            label={copy.watermarkEdge}
            value={edge}
            options={WATERMARK_EDGES}
            onChange={(watermarkEdge) => actions.prefer({ watermarkEdge })}
          />
          <ChoiceToggle
            textOf={(option) => copy.watermarkPlaces[option]}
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

export function OutroOption() {
  const { state, actions } = useExportSettings()
  return (
    <SwitchOption
      label={copy.outro}
      hint={copy.outroHint}
      checked={state.settings.outro}
      onChange={(outro) => actions.prefer({ outro })}
    />
  )
}

const useStyles = createStyles(() => ({
  group: { gap: Spacing.sm },
  places: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
}))
