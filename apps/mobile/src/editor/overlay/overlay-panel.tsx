import {
  deleteOverlay,
  reorderOverlay,
  setOverlayTransform,
  setOverlayVolume,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { VolumeSlider } from '../audio/volume-slider'
import { useEditor } from '../editor-store'

export function OverlayPanel() {
  const overlays = useEditor((state) => state.history.present.overlays)
  const selectedId = useEditor((state) => state.selectedOverlayId)
  const position = overlays.findIndex(
    (candidate) => candidate.id === selectedId
  )
  const overlay = overlays[position]
  const hasSound = useEditor(
    (state) =>
      overlay !== undefined &&
      state.history.present.assets[overlay.assetId]?.kind === 'video'
  )
  const edit = useEditor((state) => state.edit)
  const selectOverlay = useEditor((state) => state.selectOverlay)
  if (!overlay) return null

  return (
    <View style={styles.panel}>
      <SliderRow
        symbol={{
          ios: 'circle.lefthalf.filled',
          android: 'opacity',
          web: 'opacity',
        }}
        label={strings.overlay.opacity}
        value={overlay.transform.opacity}
        onChange={(opacity) =>
          edit((current) =>
            setOverlayTransform(current, overlay.id, { opacity })
          )
        }
      />
      {hasSound ? (
        <SliderRow
          symbol={
            overlay.volume === 0
              ? {
                  ios: 'speaker.slash.fill',
                  android: 'volume_off',
                  web: 'volume_off',
                }
              : {
                  ios: 'speaker.wave.2.fill',
                  android: 'volume_up',
                  web: 'volume_up',
                }
          }
          label={strings.overlay.volume}
          value={overlay.volume}
          onChange={(volume) =>
            edit((current) => setOverlayVolume(current, overlay.id, volume))
          }
        />
      ) : null}
      <View style={styles.actions}>
        <PanelButton
          symbol={{
            ios: 'square.2.layers.3d.bottom.filled',
            android: 'flip_to_back',
            web: 'flip_to_back',
          }}
          label={strings.overlay.sendBack}
          disabled={position <= 0}
          onPress={() =>
            edit((current) => reorderOverlay(current, overlay.id, -1))
          }
        />
        <PanelButton
          symbol={{
            ios: 'square.2.layers.3d.top.filled',
            android: 'flip_to_front',
            web: 'flip_to_front',
          }}
          label={strings.overlay.bringForward}
          disabled={position >= overlays.length - 1}
          onPress={() =>
            edit((current) => reorderOverlay(current, overlay.id, 1))
          }
        />
        <PanelButton
          symbol={{ ios: 'trash', android: 'delete', web: 'delete' }}
          label={strings.common.delete}
          tint={Colors.destructive}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
            edit((current) => deleteOverlay(current, overlay.id))
            selectOverlay(null)
          }}
        />
      </View>
    </View>
  )
}

function SliderRow({
  symbol,
  label,
  value,
  onChange,
}: {
  symbol: SymbolViewProps['name']
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return (
    <View style={styles.row}>
      <SymbolView name={symbol} size={18} tintColor={Colors.text} />
      <VolumeSlider label={label} value={value} onChange={onChange} />
      <Text style={styles.percent}>{Math.round(value * 100)}%</Text>
    </View>
  )
}

function PanelButton({
  symbol,
  label,
  tint = Colors.text,
  disabled = false,
  onPress,
}: {
  symbol: SymbolViewProps['name']
  label: string
  tint?: string
  disabled?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={styles.button}
    >
      <SymbolView
        name={symbol}
        size={20}
        tintColor={disabled ? Colors.textSecondary : tint}
      />
      <Text style={[styles.buttonLabel, disabled ? styles.disabled : null]}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    bottom: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: Colors.surfaceRaised,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  percent: {
    minWidth: 40,
    textAlign: 'right',
    color: Colors.textSecondary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: Spacing.xs,
  },
  button: { alignItems: 'center', gap: Spacing.xs, minWidth: 64 },
  buttonLabel: { color: Colors.text, fontSize: 11 },
  disabled: { color: Colors.textSecondary },
})
