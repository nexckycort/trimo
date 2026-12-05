import { cutoutFeatherOf, removeCutout, setCutoutFeather } from '@trimo/core'
import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { Button, ButtonText } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { LookSlider } from '../look/look-slider'
import { useTool, useToolState } from '../tools/tool-context'
import {
  cancelCutout,
  cutoutProgress,
  offerCutout,
  startCutout,
  useCutouts,
} from './cutout-store'

export function CutoutPanel() {
  const styles = useStyles()
  const { edit } = useTool()
  const cutout = useToolState((state) => {
    const overlay = state.project.overlays.find(
      (item) => item.id === state.selection?.id
    )
    if (!overlay) return undefined
    return {
      overlayId: overlay.id,
      untouched: overlay.cutout === undefined,
      active: overlay.cutout != null,
      feather: cutoutFeatherOf(overlay),
    }
  })
  const overlayId = cutout?.overlayId
  const untouched = cutout?.untouched ?? false
  const pending = useCutouts((state) =>
    overlayId ? state.pending.includes(overlayId) : false
  )

  useEffect(() => {
    if (overlayId && untouched) offerCutout(overlayId, edit)
  }, [overlayId, untouched, edit])

  if (!cutout) return null
  return (
    <View style={styles.panel}>
      {pending ? (
        <ProgressRow overlayId={cutout.overlayId} />
      ) : (
        <ToggleRow overlayId={cutout.overlayId} active={cutout.active} />
      )}
      <LookSlider
        label={strings.look.feather}
        value={cutout.feather}
        range='unit'
        disabled={!cutout.active}
        onCommit={(feather) =>
          edit((project) =>
            setCutoutFeather(project, cutout.overlayId, feather)
          )
        }
      />
    </View>
  )
}

function ToggleRow({
  overlayId,
  active,
}: {
  overlayId: string
  active: boolean
}) {
  const styles = useStyles()
  const { edit } = useTool()
  return (
    <View style={styles.row}>
      <Text style={styles.label} maxFontSizeMultiplier={1.5}>
        {strings.cutout.removeBackground}
      </Text>
      <Switch
        checked={active}
        accessibilityLabel={strings.cutout.removeBackground}
        onCheckedChange={(checked) => {
          if (checked) startCutout(overlayId, edit)
          else edit((project) => removeCutout(project, overlayId))
        }}
      />
    </View>
  )
}

function ProgressRow({ overlayId }: { overlayId: string }) {
  const styles = useStyles()
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: cutoutProgress.get()[overlayId] ?? 0 }],
  }))
  return (
    <View style={styles.row}>
      <View style={styles.progress}>
        <Text numberOfLines={1} style={styles.note} maxFontSizeMultiplier={1.5}>
          {strings.cutout.finding}
        </Text>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, fill]} />
        </View>
      </View>
      <Button
        variant='outline'
        size='sm'
        onPress={() => cancelCutout(overlayId)}
      >
        <ButtonText>{strings.common.cancel}</ButtonText>
      </Button>
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  panel: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  label: { flex: 1, color: colors.foreground, fontSize: 15 },
  progress: { flex: 1, gap: Spacing.xs },
  note: { color: colors.mutedForeground, fontSize: 13 },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.primary,
    transformOrigin: 'left',
  },
}))
