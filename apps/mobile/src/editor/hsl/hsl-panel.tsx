import {
  applyHslLut,
  type Clip,
  emptyHslRecipe,
  HSL_BANDS,
  HSL_PRESETS,
  type HslBand,
  hslBandChanged,
  type HslMix,
  type HslRecipe,
  hslRecipeHeader,
  type Lut,
  NEUTRAL_HSL_MIX,
  setClipLut,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { PanelMessage, usePanelStyles } from '../rough-cut/panel'
import { useSelectedClip, useTool, useToolState } from '../tools/tool-context'
import { HslBandGrid } from './hsl-band-grid'
import { readHslSource } from './hsl-files'
import { HslSlider } from './hsl-slider'
import { useHslPreview } from './use-hsl-preview'

const labels = strings.hsl

export function ClipHslPanel() {
  const clip = useSelectedClip()
  if (!clip) return null
  return <HslPanel key={clip.id} clip={clip} />
}

function HslPanel({ clip }: { clip: Clip }) {
  const [band, setBand] = useState<HslBand>('red')
  const uri = useToolState((state) =>
    clip.lut ? (state.project.luts?.[clip.lut.lutId]?.uri ?? null) : null
  )
  return (
    <HslSource key={uri} clip={clip} uri={uri} band={band} onBand={setBand} />
  )
}

function HslSource({
  uri,
  ...props
}: {
  clip: Clip
  uri: string | null
  band: HslBand
  onBand: (band: HslBand) => void
}) {
  const [source, setSource] = useState<HslRecipe | null | undefined>(
    uri ? undefined : null
  )

  useEffect(() => {
    if (!uri) return undefined
    let active = true
    void readHslSource(uri)
      .catch(() => null)
      .then((value) => {
        if (active) setSource(value)
      })
    return () => {
      active = false
    }
  }, [uri])

  if (source === undefined) return <PanelMessage>{labels.loading}</PanelMessage>
  return <HslControls {...props} source={source} />
}

function HslControls({
  clip,
  source,
  band,
  onBand,
}: {
  clip: Clip
  source: HslRecipe | null
  band: HslBand
  onBand: (band: HslBand) => void
}) {
  const styles = usePanelStyles()
  const rows = useRowStyles()
  const { edit } = useTool()
  const [recipe, setRecipe] = useState(() => source ?? emptyHslRecipe())
  const [before, setBefore] = useState(false)
  const pending =
    HSL_BANDS.some(({ id }) => hslBandChanged(recipe[id])) &&
    (!source || hslRecipeHeader(source) !== hslRecipeHeader(recipe))
  const supersededLutId = source && clip.lut ? clip.lut.lutId : null
  const { lut, failed, keep } = useHslPreview(
    clip.id,
    pending ? recipe : null,
    before,
    supersededLutId
  )

  const update = (next: HslRecipe | ((current: HslRecipe) => HslRecipe)) => {
    setBefore(false)
    setRecipe(next)
  }

  const apply = () => {
    if (!lut || before) return
    keep(lut)
    edit((project) => applyHslLut(project, clip.id, lut, supersededLutId))
    toast(labels.saved)
  }

  return (
    <>
      <HslActionBar
        status={statusOf({ lut, failed }, pending, before)}
        canApply={lut !== null && !before}
        canCompare={lut !== null}
        before={before}
        onToggleBefore={() => setBefore((current) => !current)}
        onApply={apply}
        onRemove={
          source
            ? () => edit((project) => setClipLut(project, clip.id, null))
            : null
        }
      />
      <ScrollView contentContainerStyle={styles.body}>
        <PanelMessage>{labels.hint}</PanelMessage>
        <HslPresets onPick={update} />
        <HslBandGrid recipe={recipe} band={band} onSelect={onBand} />
        <HslChannels
          mix={recipe[band]}
          onCommit={(channel, value) =>
            update((current) => ({
              ...current,
              [band]: { ...current[band], [channel]: value },
            }))
          }
        />
        <View style={rows.row}>
          <Button
            variant='ghost'
            size='sm'
            disabled={!hslBandChanged(recipe[band])}
            onPress={() =>
              update((current) => ({ ...current, [band]: NEUTRAL_HSL_MIX }))
            }
          >
            <ButtonText>{labels.resetBand}</ButtonText>
          </Button>
          <Button
            variant='ghost'
            size='sm'
            onPress={() => update(source ?? emptyHslRecipe())}
          >
            <ButtonText>{labels.discard}</ButtonText>
          </Button>
        </View>
        {(clip.lut && !source) || clip.filter ? (
          <PanelMessage>{labels.replace}</PanelMessage>
        ) : null}
      </ScrollView>
    </>
  )
}

const useRowStyles = createStyles(() => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  bar: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
}))

function HslActionBar({
  status,
  canApply,
  canCompare,
  before,
  onToggleBefore,
  onApply,
  onRemove,
}: {
  status: string
  canApply: boolean
  canCompare: boolean
  before: boolean
  onToggleBefore: () => void
  onApply: () => void
  onRemove: (() => void) | null
}) {
  const rows = useRowStyles()
  return (
    <View style={rows.bar}>
      <View style={rows.row}>
        <Button
          variant='outline'
          size='sm'
          disabled={!canCompare}
          testID='hsl-before'
          onPress={onToggleBefore}
        >
          <ButtonText>{before ? labels.after : labels.before}</ButtonText>
        </Button>
        <Button
          size='sm'
          disabled={!canApply}
          testID='hsl-apply'
          onPress={onApply}
        >
          <ButtonText>{labels.apply}</ButtonText>
        </Button>
        {onRemove ? (
          <Button
            variant='ghost'
            size='sm'
            testID='hsl-remove'
            onPress={onRemove}
          >
            <ButtonText>{labels.remove}</ButtonText>
          </Button>
        ) : null}
      </View>
      <PanelMessage>{status}</PanelMessage>
    </View>
  )
}

function HslPresets({ onPick }: { onPick: (recipe: HslRecipe) => void }) {
  const rows = useRowStyles()
  return (
    <View style={rows.row}>
      <PresetButton id='coast' onPick={onPick} />
      <PresetButton id='sunset' onPick={onPick} />
      <PresetButton id='monoRed' onPick={onPick} />
    </View>
  )
}

function PresetButton({
  id,
  onPick,
}: {
  id: keyof typeof HSL_PRESETS
  onPick: (recipe: HslRecipe) => void
}) {
  return (
    <Button
      variant='outline'
      size='sm'
      testID={`hsl-preset-${id}`}
      onPress={() => onPick(HSL_PRESETS[id])}
    >
      <ButtonText>{labels.presets[id]}</ButtonText>
    </Button>
  )
}

function HslChannels({
  mix,
  onCommit,
}: {
  mix: HslMix
  onCommit: (channel: keyof HslMix, value: number) => void
}) {
  return (
    <>
      <HslSlider channel='hue' value={mix.hue} onCommit={onCommit} />
      <HslSlider
        channel='saturation'
        value={mix.saturation}
        onCommit={onCommit}
      />
      <HslSlider
        channel='lightness'
        value={mix.lightness}
        onCommit={onCommit}
      />
    </>
  )
}

const statusOf = (
  preview: { lut: Lut | null; failed: boolean },
  pending: boolean,
  before: boolean
) => {
  if (preview.failed) return labels.failed
  if (!pending) return labels.saveHint
  if (!preview.lut) return labels.loading
  return before ? labels.original : labels.preview
}
