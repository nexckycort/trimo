import { useSelector } from '@tanstack/react-store'
import {
  ADJUSTMENT_KEYS,
  type AdjustmentKey,
  adjustmentRange,
  type Adjustments,
  isNeutral,
  type LookTarget,
  resetAdjustments,
  setAdjustment,
  setAdjustments,
} from '@trimo/core'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import Brightness6Icon from '~icons/material-symbols/brightness-6'
import ContentCopyIcon from '~icons/material-symbols/content-copy'
import ContentPasteIcon from '~icons/material-symbols/content-paste'
import ContrastIcon from '~icons/material-symbols/contrast'
import DarkModeIcon from '~icons/material-symbols/dark-mode'
import DetailsIcon from '~icons/material-symbols/details'
import ExposureIcon from '~icons/material-symbols/exposure'
import FoggyIcon from '~icons/material-symbols/foggy'
import LightModeIcon from '~icons/material-symbols/light-mode'
import PaletteIcon from '~icons/material-symbols/palette'
import RestartAltIcon from '~icons/material-symbols/restart-alt'
import ThermostatIcon from '~icons/material-symbols/thermostat'
import VignetteIcon from '~icons/material-symbols/vignette'
import WaterDropIcon from '~icons/material-symbols/water-drop'
import { Button } from '@/components/ui/button'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { adjustClipboard } from './adjust-clipboard'
import { LookSlider } from './look-slider'

export function AdjustControls({
  target,
  adjust,
  children,
}: {
  target: LookTarget
  adjust: Adjustments
  children?: ReactNode
}) {
  const [selected, setSelected] = useState<AdjustmentKey>('brightness')
  const copied = useSelector(adjustClipboard)
  return (
    <div className='flex flex-col gap-4'>
      <OptionGrid
        aria-label={strings.look.adjust}
        value={selected}
        onValueChange={(value) => {
          const key = ADJUSTMENT_KEYS.find((candidate) => candidate === value)
          if (key) setSelected(key)
        }}
      >
        {ADJUSTMENT_KEYS.map((key) => {
          const Icon = ICONS[key]
          return (
            <OptionTile
              key={key}
              value={key}
              label={strings.look.adjustments[key]}
            >
              <Icon />
              {adjust[key] === 0 ? null : (
                <span className='absolute top-0.5 right-0.5 size-1.5 rounded-full bg-primary' />
              )}
            </OptionTile>
          )
        })}
      </OptionGrid>
      <LookSlider
        key={selected}
        label={strings.look.adjustments[selected]}
        value={adjust[selected]}
        range={adjustmentRange(selected)}
        change={(project, value) =>
          setAdjustment(project, target, selected, value)
        }
      />
      <div className='flex flex-wrap justify-end gap-2'>
        <Button
          variant='outline'
          size='sm'
          disabled={isNeutral(adjust)}
          onClick={() => edit((project) => resetAdjustments(project, target))}
        >
          <RestartAltIcon />
          {strings.look.reset}
        </Button>
        <Button
          variant='outline'
          size='sm'
          onClick={() => {
            adjustClipboard.setState(() => adjust)
            toast(strings.look.adjustmentsCopied)
          }}
        >
          <ContentCopyIcon />
          {strings.look.copyAdjustments}
        </Button>
        <Button
          variant='outline'
          size='sm'
          disabled={!copied}
          onClick={() => {
            if (copied)
              edit((project) => setAdjustments(project, target, copied))
          }}
        >
          <ContentPasteIcon />
          {strings.look.pasteAdjustments}
        </Button>
        {children}
      </div>
    </div>
  )
}

const ICONS = {
  brightness: Brightness6Icon,
  contrast: ContrastIcon,
  saturation: WaterDropIcon,
  exposure: ExposureIcon,
  highlights: LightModeIcon,
  shadows: DarkModeIcon,
  temperature: ThermostatIcon,
  tint: PaletteIcon,
  sharpen: DetailsIcon,
  fade: FoggyIcon,
  vignette: VignetteIcon,
} satisfies Record<AdjustmentKey, unknown>
