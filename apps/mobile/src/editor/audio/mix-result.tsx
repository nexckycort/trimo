import { LOUDNESS_TARGETS, type LoudnessTarget } from '@trimo/core'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { font, space } from '@/components/ui/tokens'
import { useExportSettings } from '@/export/export-settings'
import { locale, strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { PanelMessage } from '../rough-cut/panel'
import { useTool } from '../tools/tool-context'
import { estimateMix, type MixCheck } from './mix-measure'

const copy = strings.audioMix

export function MixResult({ mix }: { mix: MixCheck }) {
  const styles = useStyles()
  const tool = useTool()
  const { state, actions } = useExportSettings()
  const [target, setTarget] = useState<LoudnessTarget>(state.settings.loudness)
  if (mix.truePeakDbtp === null)
    return <PanelMessage>{copy.silent}</PanelMessage>
  const estimate = estimateMix(mix, target)
  return (
    <>
      <View style={styles.section}>
        <Text style={styles.heading}>{copy.current}</Text>
        <Measurements
          integrated={mix.integratedLufs}
          peak={mix.truePeakDbtp}
          testID='mix-integrated'
        />
        {mix.loudnessRangeLu !== null ? (
          <Reading
            label={copy.range}
            value={level(mix.loudnessRangeLu, 'LU')}
          />
        ) : null}
        {mix.integratedLufs === null ? (
          <PanelMessage>{copy.noLoudness}</PanelMessage>
        ) : null}
      </View>
      <View style={styles.section}>
        <Text style={styles.heading}>{copy.target}</Text>
        <ToggleGroup
          type='single'
          value={target}
          accessibilityLabel={copy.target}
          onValueChange={(value) => {
            const next = LOUDNESS_TARGETS.find((item) => item === value)
            if (next) setTarget(next)
          }}
        >
          {LOUDNESS_TARGETS.map((item) => (
            <ToggleGroupItem
              key={item}
              value={item}
              accessibilityLabel={strings.export.loudnessOptions[item]}
            >
              <ToggleGroupItemText>
                {strings.export.loudnessOptions[item]}
              </ToggleGroupItemText>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {target !== 'off' && mix.integratedLufs !== null ? (
          <>
            <Text style={styles.heading}>{copy.estimate}</Text>
            <Measurements
              integrated={estimate.integratedLufs}
              peak={estimate.truePeakDbtp}
            />
            <PanelMessage>
              {`${copy.gain}: ${level(estimate.gainDb, 'dB', true)}. ${copy.beforeEncoding}`}
            </PanelMessage>
            {estimate.limitedByPeak ? (
              <PanelMessage>{copy.peakLimit}</PanelMessage>
            ) : null}
          </>
        ) : null}
        <Button
          variant='secondary'
          onPress={() => {
            actions.prefer({ loudness: target })
            toast(copy.applied)
          }}
        >
          <ButtonText>{copy.apply}</ButtonText>
        </Button>
      </View>
      {mix.loudRegions.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.heading}>{copy.regions}</Text>
          <PanelMessage>{copy.regionHint}</PanelMessage>
          {mix.loudRegions.map((region, index) => (
            <Button
              key={region.startUs}
              testID={`mix-region-${index}`}
              variant='ghost'
              size='sm'
              style={styles.region}
              onPress={async () => {
                await tool.pause()
                tool.seek(region.loudestAtUs)
              }}
            >
              <ButtonText>{timecode(region.loudestAtUs)}</ButtonText>
              <ButtonText>{level(region.momentaryLufs, 'LUFS')}</ButtonText>
            </Button>
          ))}
        </View>
      ) : null}
    </>
  )
}

function Measurements({
  integrated,
  peak,
  testID,
}: {
  integrated: number | null
  peak: number | null
  testID?: string
}) {
  return (
    <>
      <Reading
        label={copy.integrated}
        value={level(integrated, 'LUFS')}
        testID={testID}
      />
      <Reading label={copy.peak} value={level(peak, 'dBTP')} />
    </>
  )
}

function Reading({
  label,
  value,
  testID,
}: {
  label: string
  value: string
  testID?: string
}) {
  const styles = useStyles()
  return (
    <View style={styles.reading}>
      <Text style={styles.label}>{label}</Text>
      <Text testID={testID} style={styles.value}>
        {value}
      </Text>
    </View>
  )
}

const numberOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 }
const plain = new Intl.NumberFormat(locale, numberOptions)
const signed = new Intl.NumberFormat(locale, {
  ...numberOptions,
  signDisplay: 'exceptZero',
})

const level = (value: number | null, unit: string, sign = false) =>
  value === null ? '—' : `${(sign ? signed : plain).format(value)} ${unit}`

const timecode = (us: number) => {
  const centiseconds = Math.floor(us / 10_000)
  const minutes = Math.floor(centiseconds / 6000)
  const seconds = Math.floor(centiseconds / 100) % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(centiseconds % 100).padStart(2, '0')}`
}

const useStyles = createStyles((colors) => ({
  section: { gap: space.sm },
  heading: { ...font.label, color: colors.foreground },
  reading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: { ...font.body, color: colors.mutedForeground },
  value: {
    ...font.body,
    color: colors.foreground,
    fontVariant: ['tabular-nums'],
  },
  region: { justifyContent: 'space-between' },
}))
