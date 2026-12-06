import { DEFAULT_CHROMA, setOverlayChroma } from '@trimo/core'
import BlockIcon from '~icons/material-symbols/block'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { useLiveSelectedOverlay } from '../tools/tool-hooks'
import { LookSlider } from './look-slider'

const KEY_COLORS = [
  { key: 'green', hex: '#00ff00' },
  { key: 'screenGreen', hex: '#00b140' },
  { key: 'blue', hex: '#0000ff' },
  { key: 'screenBlue', hex: '#0047bb' },
  { key: 'magenta', hex: '#ff00ff' },
] as const

export function ChromaPanel() {
  const overlay = useLiveSelectedOverlay()
  if (!overlay) return null
  const chroma = overlay.chroma ?? null
  const sliders = [
    { key: 'similarity', label: strings.look.similarity },
    { key: 'smoothness', label: strings.look.smoothness },
    { key: 'spill', label: strings.look.spill },
  ] as const
  return (
    <div className='flex flex-col gap-4'>
      <OptionGrid
        aria-label={strings.look.chroma}
        value={chroma?.color ?? OFF}
        onValueChange={(value) => {
          const color = KEY_COLORS.find((candidate) => candidate.hex === value)
          edit((project) =>
            setOverlayChroma(
              project,
              overlay.id,
              color ? { ...(chroma ?? DEFAULT_CHROMA), color: color.hex } : null
            )
          )
        }}
      >
        <OptionTile value={OFF} label={strings.look.chromaOff}>
          <BlockIcon className='text-muted-foreground' />
        </OptionTile>
        {KEY_COLORS.map((color) => (
          <OptionTile
            key={color.key}
            value={color.hex}
            label={strings.look.keyColors[color.key]}
          >
            <span
              className='absolute inset-0'
              style={{ backgroundColor: color.hex }}
            />
          </OptionTile>
        ))}
      </OptionGrid>
      {sliders.map((slider) => (
        <LookSlider
          key={slider.key}
          label={slider.label}
          value={chroma?.[slider.key] ?? DEFAULT_CHROMA[slider.key]}
          range='unit'
          disabled={chroma === null}
          change={(project, value) =>
            chroma
              ? setOverlayChroma(project, overlay.id, {
                  ...chroma,
                  [slider.key]: value,
                })
              : project
          }
        />
      ))}
    </div>
  )
}

const OFF = 'off'
