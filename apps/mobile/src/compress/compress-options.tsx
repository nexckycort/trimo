import {
  BYTES_PER_MEGABYTE,
  COMPRESS_PRESETS,
  type CompressPreset,
  compressPlan,
  type CompressTarget,
  MIN_TARGET_MEGABYTES,
} from '@trimo/core'
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { type ExportCapabilities, TrimoEngine } from 'trimo-engine'
import { Label } from '@/components/ui/label'
import { Slider, SliderValue } from '@/components/ui/slider'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import type { PickedVideo } from '@/lib/media-import'
import { createStyles } from '@/theme/use-theme'
import { PrimaryButton } from '../export/sheet-button'
import { formatBytes, totalBytes } from './compress-bytes'

export function CompressOptions({
  videos,
  onStart,
}: {
  videos: readonly PickedVideo[]
  onStart: (target: CompressTarget) => void
}) {
  const styles = useStyles()
  const capabilities = useCapabilities(videos)
  const largestMegabytes = Math.max(
    MIN_TARGET_MEGABYTES + 1,
    Math.ceil(
      Math.max(...videos.map((video) => video.bytes)) / BYTES_PER_MEGABYTE
    )
  )
  const [preset, setPreset] = useState<CompressPreset>('whatsapp')
  const [megabytes, setMegabytes] = useState(() =>
    Math.max(MIN_TARGET_MEGABYTES, Math.round(largestMegabytes / 4))
  )
  const liveMegabytes = useSharedValue(megabytes)
  const target: CompressTarget = {
    preset,
    megabytes,
    hevc: capabilities.hevc,
    maxFrameRate: capabilities.maxFrameRate,
  }
  const plans = videos.map((video) => compressPlan(video, target))
  const before = totalBytes(videos.map((video) => video.bytes))
  const after = totalBytes(plans.map((plan) => plan.estimatedBytes))
  const overflow = plans.find((plan) => !plan.fitsTarget)

  return (
    <View style={styles.body}>
      <Text style={styles.meta}>
        {strings.compress.selection(videos.length, formatBytes(before))}
      </Text>
      <View style={styles.option}>
        <Label>{strings.compress.target}</Label>
        <ToggleGroup
          type='single'
          value={preset}
          accessibilityLabel={strings.compress.target}
          onValueChange={(value) => {
            const next = COMPRESS_PRESETS.find((item) => item === value)
            if (next) setPreset(next)
          }}
        >
          {COMPRESS_PRESETS.map((item) => (
            <ToggleGroupItem
              key={item}
              value={item}
              accessibilityLabel={strings.compress.presets[item]}
            >
              <ToggleGroupItemText>
                {strings.compress.presets[item]}
              </ToggleGroupItemText>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Text style={styles.meta}>{strings.compress.hints[preset]}</Text>
      </View>
      {preset === 'size' ? (
        <View style={styles.option}>
          <Label>{strings.compress.maxSize}</Label>
          <View style={styles.sliderRow}>
            <View style={styles.slider}>
              <Slider
                value={megabytes}
                min={MIN_TARGET_MEGABYTES}
                max={largestMegabytes}
                step={1}
                liveValue={liveMegabytes}
                accessibilityLabel={strings.compress.maxSize}
                accessibilityValueText={strings.compress.megabytes(megabytes)}
                onValueCommit={setMegabytes}
              />
            </View>
            <SliderValue value={liveMegabytes} format={formatMegabytes} />
          </View>
        </View>
      ) : null}
      <Text style={styles.estimate}>
        {strings.compress.estimate(
          formatBytes(before),
          formatBytes(after),
          Math.max(0, Math.round((1 - after / Math.max(before, 1)) * 100))
        )}
      </Text>
      {overflow ? (
        <Text style={styles.meta}>
          {strings.compress.tooLong(formatBytes(overflow.estimatedBytes))}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <PrimaryButton
          label={strings.compress.start}
          onPress={() => onStart(target)}
        />
      </View>
    </View>
  )
}

const UNKNOWN: ExportCapabilities = { hevc: false, maxFrameRate: 0 }

const useCapabilities = (videos: readonly PickedVideo[]) => {
  const [capabilities, setCapabilities] = useState(UNKNOWN)

  useEffect(() => {
    void TrimoEngine.exportCapabilities(videos.map((video) => video.uri)).then(
      setCapabilities,
      () => setCapabilities(UNKNOWN)
    )
  }, [videos])

  return capabilities
}

const formatMegabytes = (value: number) => {
  'worklet'
  return `${Math.round(value)} MB`
}

const useStyles = createStyles((colors) => ({
  body: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  option: { gap: Spacing.sm },
  sliderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  slider: { flex: 1 },
  meta: { color: colors.mutedForeground, fontSize: 13 },
  estimate: { color: colors.foreground, fontSize: 16, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.sm },
}))
