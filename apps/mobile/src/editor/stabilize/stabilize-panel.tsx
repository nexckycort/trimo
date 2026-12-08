import {
  setClipStabilization,
  STABILIZE_LEVEL_NAMES,
  STABILIZE_LEVELS,
  type StabilizationStatus,
  type StabilizationTarget,
  stabilizationStatus,
  stabilizationTarget,
  stabilizedAsset,
  stabilizeLevelOf,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { Button, ButtonText } from '@/components/ui/button'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useSelectedClip, useTool, useToolState } from '../tools/tool-context'
import {
  analyzeStabilization,
  motionProgress,
  useStabilization,
} from './stabilize-store'

const OFF = 'off'

export function StabilizePanel() {
  const styles = useStyles()
  const { edit } = useTool()
  const clip = useSelectedClip()
  const assetId = useToolState(
    (state) => clip && stabilizedAsset(state.project, clip)?.id
  )
  const target = useToolState(
    (state) => clip && stabilizationTarget(state.project, clip)
  )
  if (!clip) return null
  return (
    <View style={styles.panel}>
      <ToggleGroup
        type='single'
        value={stabilizeLevelOf(clip) ?? OFF}
        accessibilityLabel={strings.stabilize.title}
        onValueChange={(value) => {
          const level = STABILIZE_LEVEL_NAMES.find((name) => name === value)
          if (assetId && level) analyzeStabilization(assetId)
          edit((project) =>
            setClipStabilization(
              project,
              clip.id,
              level ? STABILIZE_LEVELS[level] : null
            )
          )
        }}
      >
        <ToggleGroupItem value={OFF} accessibilityLabel={strings.stabilize.off}>
          <ToggleGroupItemText>{strings.stabilize.off}</ToggleGroupItemText>
        </ToggleGroupItem>
        {STABILIZE_LEVEL_NAMES.map((level) => (
          <ToggleGroupItem
            key={level}
            value={level}
            accessibilityLabel={strings.stabilize.levels[level]}
          >
            <ToggleGroupItemText>
              {strings.stabilize.levels[level]}
            </ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <StabilizeStatus target={target} />
    </View>
  )
}

function StabilizeStatus({
  target,
}: {
  target: StabilizationTarget | undefined
}) {
  const styles = useStyles()
  const status = useStabilization((state) => stabilizationStatus(state, target))
  const action = target ? ACTIONS[status] : undefined
  return (
    <View style={styles.status}>
      <View style={styles.row}>
        <Text
          numberOfLines={2}
          style={styles.note}
          maxFontSizeMultiplier={1.5}
          accessibilityLiveRegion='polite'
        >
          {NOTES[status]}
        </Text>
        {action && target ? (
          <Button
            variant='secondary'
            size='sm'
            testID='stabilize-analyze'
            onPress={() => analyzeStabilization(target.asset.id)}
          >
            <ButtonText>{action}</ButtonText>
          </Button>
        ) : null}
      </View>
      {status === 'analyzing' && target ? (
        <AnalysisProgress assetId={target.asset.id} />
      ) : null}
    </View>
  )
}

function AnalysisProgress({ assetId }: { assetId: string }) {
  const styles = useStyles()
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: motionProgress.get()[assetId] ?? 0 }],
  }))
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, fill]} />
    </View>
  )
}

const NOTES: Record<StabilizationStatus, string> = {
  off: strings.stabilize.hint,
  needsAnalysis: strings.stabilize.needsAnalysis,
  analyzing: strings.stabilize.analyzing,
  ready: strings.stabilize.ready,
  unavailable: strings.stabilize.unavailable,
}

const ACTIONS: Partial<Record<StabilizationStatus, string>> = {
  needsAnalysis: strings.stabilize.analyze,
  unavailable: strings.stabilize.retry,
}

const useStyles = createStyles((colors) => ({
  panel: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  status: { gap: Spacing.xs, minHeight: 28 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  note: { flex: 1, color: colors.mutedForeground, fontSize: 13 },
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
