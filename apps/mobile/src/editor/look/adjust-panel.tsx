import {
  ADJUSTMENT_KEYS,
  type Adjustments,
  adjustmentsOf,
  isNeutral,
  type LookTarget,
  resetAdjustments,
  setAdjustment,
} from '@trimo/core'
import { StyleSheet, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import {
  useSelectedClip,
  useSelectedOverlay,
  useTool,
} from '../tools/tool-context'
import { LookSlider } from './look-slider'

export function ClipAdjustPanel() {
  const clip = useSelectedClip()
  if (!clip) return null
  return <AdjustPanel kind='clip' id={clip.id} adjust={adjustmentsOf(clip)} />
}

export function OverlayAdjustPanel() {
  const overlay = useSelectedOverlay()
  if (!overlay) return null
  return (
    <AdjustPanel
      kind='overlay'
      id={overlay.id}
      adjust={adjustmentsOf(overlay)}
    />
  )
}

function AdjustPanel({
  kind,
  id,
  adjust,
}: LookTarget & { adjust: Adjustments }) {
  const { edit } = useTool()
  const target = { kind, id }
  return (
    <View style={styles.panel}>
      <View style={styles.actions}>
        <Button
          variant='outline'
          size='sm'
          disabled={isNeutral(adjust)}
          onPress={() => edit((project) => resetAdjustments(project, target))}
        >
          <ButtonIcon name={RESET} />
          <ButtonText>{strings.look.reset}</ButtonText>
        </Button>
      </View>
      <View style={styles.rows}>
        {ADJUSTMENT_KEYS.map((key) => (
          <LookSlider
            key={key}
            label={strings.look.adjustments[key]}
            value={adjust[key]}
            range='signed'
            onCommit={(value) =>
              edit((project) => setAdjustment(project, target, key, value))
            }
          />
        ))}
      </View>
    </View>
  )
}

const RESET = {
  ios: 'arrow.counterclockwise',
  android: 'restart_alt',
  web: 'restart_alt',
} as const

const styles = StyleSheet.create({
  panel: { flex: 1, paddingBottom: Spacing.md },
  rows: { paddingHorizontal: Spacing.lg },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xs,
  },
})
