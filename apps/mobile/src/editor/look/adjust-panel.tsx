import {
  ADJUSTMENT_KEYS,
  adjustmentRange,
  type Adjustments,
  adjustmentsOf,
  isNeutral,
  type LookTarget,
  resetAdjustments,
  setAdjustment,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { FlatList, StyleSheet, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import {
  useSelectedClip,
  useSelectedOverlay,
  useTool,
} from '../tools/tool-context'
import { ADJUST_HIDDEN_PX } from './adjust-snap'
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
      <FlatList
        data={ADJUSTMENT_KEYS}
        extraData={adjust}
        keyExtractor={adjustmentKey}
        style={styles.scroll}
        contentContainerStyle={styles.rows}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <LookSlider
            label={strings.look.adjustments[item]}
            value={adjust[item]}
            range={adjustmentRange(item)}
            onCommit={(value) =>
              edit((project) => setAdjustment(project, target, item, value))
            }
          />
        )}
      />
    </View>
  )
}

const adjustmentKey = (key: string) => key

const RESET = {
  ios: 'arrow.counterclockwise',
  android: 'restart_alt',
  web: 'restart_alt',
} as const

const styles = StyleSheet.create({
  panel: { flex: 1, paddingBottom: Spacing.md },
  scroll: { flex: 1 },
  rows: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: ADJUST_HIDDEN_PX,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xs,
  },
})
