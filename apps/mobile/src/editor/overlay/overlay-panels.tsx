import {
  type Overlay,
  type Project,
  setOverlayVolume,
  setTransformAt,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import { StyleSheet, View } from 'react-native'
import {
  type SharedValue,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatPercent } from '@/components/ui/slider-math'
import { strings } from '@/i18n/strings'
import { useColors } from '@/theme/use-theme'
import { VolumeControl } from '../audio/volume-control'
import { transformAt } from '../timeline/keyframes'
import { useSelectedOverlay, useTool } from '../tools/tool-context'
import { useLiveEdit } from '../tools/use-live-edit'

export function OverlayOpacityPanel() {
  const overlay = useSelectedOverlay()
  const { playheadUs } = useTool()
  if (!overlay) return null
  return (
    <OpacityRow
      overlay={overlay}
      playheadUs={playheadUs}
      change={(current, opacity) =>
        setTransformAt(current, overlay.id, playheadUs.get(), { opacity })
      }
    />
  )
}

function OpacityRow({
  overlay,
  playheadUs,
  change,
}: {
  overlay: Overlay
  playheadUs: SharedValue<number>
  change: (project: Project, opacity: number) => Project
}) {
  const colors = useColors()
  const liveEdit = useLiveEdit(change)
  const level = useSharedValue(overlay.transform.opacity)

  // oxlint-disable-next-line react-doctor/rn-animation-reaction-as-derived -- the slider writes this level while dragging
  useAnimatedReaction(
    () => transformAt(overlay, playheadUs.get()).opacity,
    (opacity) => level.set(opacity),
    [overlay]
  )

  return (
    <View style={styles.row}>
      <SymbolView
        name={{
          ios: 'circle.lefthalf.filled',
          android: 'opacity',
          web: 'opacity',
        }}
        size={20}
        tintColor={colors.foreground}
      />
      <Slider
        value={overlay.transform.opacity}
        nudge={0.01}
        liveValue={level}
        accessibilityLabel={strings.overlay.opacity}
        accessibilityValueText={`${Math.round(overlay.transform.opacity * 100)}%`}
        {...liveEdit}
      />
      <SliderValue value={level} format={formatPercent} />
    </View>
  )
}

export function OverlayVolumePanel() {
  const overlay = useSelectedOverlay()
  const { edit } = useTool()
  if (!overlay) return null
  return (
    <VolumeControl
      label={strings.overlay.volume}
      value={overlay.volume}
      onCommit={(volume) =>
        edit((current) => setOverlayVolume(current, overlay.id, volume))
      }
    />
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
})
