import {
  type Clip,
  emptyHslRecipe,
  gradeHsl,
  HSL_BANDS,
  HSL_CHANNELS,
  HSL_LIMITS,
  HSL_PRESETS,
  type HslBand,
  hslBandChanged,
  type HslRecipe,
  hslRecipeHeader,
  hslToRgb,
  NEUTRAL_HSL_MIX,
  setClipLut,
} from '@trimo/core'
import { Fragment, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { ReadFailure } from '../read-failure'
import { ParamSlider } from '../rough-cut/param-slider'
import { useSelectedClip, useToolState } from '../tools/tool-hooks'
import { readColor, saveColor, useColor } from './hsl-files'

const labels = strings.hsl

export function ClipHslPanel() {
  const clip = useSelectedClip()
  if (!clip) return null
  return (
    <Fragment key={clip.id}>
      <HslPanel clip={clip} />
    </Fragment>
  )
}

function HslPanel({ clip }: { clip: Clip }) {
  const [band, setBand] = useState<HslBand>('red')
  const uri = useToolState(
    (state) => clip.lut && state.project.luts?.[clip.lut.lutId]?.uri
  )
  return (
    <ColorSource
      key={uri}
      clip={clip}
      uri={uri}
      band={band}
      setBand={setBand}
    />
  )
}

type ColorProps = {
  clip: Clip
  band: HslBand
  setBand: (band: HslBand) => void
}

function ColorSource({
  uri,
  ...props
}: ColorProps & { uri: string | undefined | null }) {
  const [source, setSource] = useState<HslRecipe | null | undefined | 'failed'>(
    uri ? undefined : null
  )
  useEffect(() => {
    if (!uri || source !== undefined) return undefined
    let active = true
    void readColor(uri)
      .catch(() => 'failed' as const)
      .then((value) => {
        if (active) setSource(value)
      })
    return () => {
      active = false
    }
  }, [uri, source])
  if (source === undefined) return <p role='status'>{labels.loading}</p>
  if (source === 'failed')
    return (
      <ReadFailure
        message={labels.readFailed}
        retry={() => setSource(undefined)}
      />
    )
  return <ColorControls {...props} source={source} />
}

function ColorControls({
  clip,
  source,
  band,
  setBand,
}: ColorProps & { source: HslRecipe | null }) {
  const [recipe, setRecipe] = useState<HslRecipe>(
    () => source ?? emptyHslRecipe()
  )
  const [saving, setSaving] = useState(false)
  const [before, setBefore] = useState(false)
  const changed = HSL_BANDS.some(({ id }) => hslBandChanged(recipe[id]))
  const pending =
    changed && (!source || hslRecipeHeader(source) !== hslRecipeHeader(recipe))
  const { preview, failed } = useColor(
    clip,
    pending ? recipe : null,
    before,
    source && clip.lut ? clip.lut.lutId : null
  )
  const apply = async () => {
    if (!preview || saving || before) return
    setSaving(true)
    const saved = await saveColor(preview).catch(() => false)
    setSaving(false)
    if (!saved) {
      toast.error(strings.webProjects.saveFailed)
      return
    }
    toast.success(labels.saved)
  }
  const update = (next: HslRecipe) => {
    setBefore(false)
    setRecipe(next)
  }
  const status = () => {
    if (failed) return labels.failed
    if (saving) return labels.saving
    if (!pending) return labels.saveHint
    if (!preview) return labels.loading
    return before ? labels.original : labels.preview
  }
  return (
    <fieldset disabled={saving} className='flex min-w-0 flex-col gap-4'>
      <p className='text-xs text-muted-foreground'>{labels.hint}</p>
      <div className='flex flex-wrap gap-1'>
        {(['coast', 'sunset', 'monoRed'] as const).map((id) => (
          <Button
            key={id}
            variant='outline'
            size='sm'
            onClick={() => update(HSL_PRESETS[id])}
          >
            {labels.presets[id]}
          </Button>
        ))}
      </div>
      <OptionGrid
        aria-label={labels.band}
        value={band}
        onValueChange={(value) => {
          const selected = HSL_BANDS.find(({ id }) => id === value)
          if (selected) setBand(selected.id)
        }}
        className='grid-cols-4'
      >
        {HSL_BANDS.map(({ id, angle }) => {
          const [r = 0, g = 0, b = 0] = hslToRgb(angle, 0.8, 0.53)
          const after = gradeHsl(recipe, r, g, b)
          return (
            <OptionTile label={labels.bands[id]} value={id} key={id}>
              <span
                className='absolute inset-0'
                style={{
                  backgroundImage: `linear-gradient(125deg, color(srgb ${r} ${g} ${b}) 50%, color(srgb ${after.join(' ')}) 50%)`,
                }}
              />
              {hslBandChanged(recipe[id]) ? (
                <span className='absolute top-1 right-1 size-2 rounded-full bg-background ring-1 ring-foreground' />
              ) : null}
            </OptionTile>
          )
        })}
      </OptionGrid>
      {HSL_CHANNELS.map((channel) => (
        <ParamSlider
          key={channel}
          label={labels[channel]}
          min={-HSL_LIMITS[channel]}
          max={HSL_LIMITS[channel]}
          step={1}
          value={recipe[band][channel]}
          format={(n) =>
            `${n > 0 ? '+' : ''}${n}${channel === 'hue' ? '°' : '%'}`
          }
          onChange={(n) =>
            update({ ...recipe, [band]: { ...recipe[band], [channel]: n } })
          }
        />
      ))}
      <div className='flex flex-wrap gap-1'>
        <Button
          size='sm'
          variant='ghost'
          disabled={!hslBandChanged(recipe[band])}
          onClick={() => update({ ...recipe, [band]: NEUTRAL_HSL_MIX })}
        >
          {labels.resetBand}
        </Button>
        <Button
          size='sm'
          variant='ghost'
          onClick={() => update(source ?? emptyHslRecipe())}
        >
          {labels.discard}
        </Button>
        {source ? (
          <Button
            size='sm'
            variant='ghost'
            onClick={() => edit((p) => setClipLut(p, clip.id, null))}
          >
            {labels.remove}
          </Button>
        ) : null}
      </div>
      {(clip.lut && !source) || clip.filter ? (
        <p className='text-xs text-muted-foreground'>{labels.replace}</p>
      ) : null}
      <p role='status' className='text-xs text-muted-foreground'>
        {status()}
      </p>
      <div className='flex flex-wrap gap-2'>
        <Button
          size='sm'
          variant='outline'
          disabled={!preview}
          aria-pressed={before}
          onClick={() => setBefore(!before)}
        >
          {before ? labels.after : labels.before}
        </Button>
        <Button
          size='sm'
          disabled={!preview || before || saving}
          onClick={() => void apply()}
        >
          {labels.apply}
        </Button>
      </div>
    </fieldset>
  )
}
