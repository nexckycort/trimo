import {
  CANVAS_RATIOS,
  type CanvasRatio,
  canvasRatioOf,
  setBackground,
  setCanvasRatio,
} from '@trimo/core'
import type { ReactNode } from 'react'
import BlurOnIcon from '~icons/material-symbols/blur-on'
import ImageIcon from '~icons/material-symbols/image-outline'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { useBrandColors } from '../brand/brand-store'
import { edit } from '../editor-store'
import { formatPercent } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { useLiveToolState, useToolState } from '../tools/tool-hooks'
import { CustomColor } from './custom-color'

export function CanvasPanel() {
  return (
    <div className='flex flex-col gap-5'>
      <Section title={strings.canvas.ratio}>
        <RatioPicker />
      </Section>
      <Section title={strings.canvas.background}>
        <BackgroundPicker />
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className='flex flex-col gap-2'>
      <h3 className='text-xs font-medium text-muted-foreground'>{title}</h3>
      {children}
    </section>
  )
}

function RatioPicker() {
  const selected = useToolState((state) => canvasRatioOf(state.project))
  return (
    <OptionGrid
      aria-label={strings.canvas.ratio}
      value={selected ?? ''}
      onValueChange={(value) => {
        const ratio = CANVAS_RATIOS.find((candidate) => candidate === value)
        if (ratio) edit((project) => setCanvasRatio(project, ratio))
      }}
    >
      {CANVAS_RATIOS.map((ratio) => (
        <OptionTile
          key={ratio}
          value={ratio}
          label={ratio === 'original' ? strings.canvas.original : ratio}
        >
          {ratio === 'original' ? (
            <ImageIcon className='text-muted-foreground' />
          ) : (
            <span
              className='rounded-[3px] border-2 border-foreground'
              style={ratioShape(ratio)}
            />
          )}
        </OptionTile>
      ))}
    </OptionGrid>
  )
}

export function BackgroundPicker() {
  const background = useLiveToolState((state) => state.project.background)
  const amount = background.kind === 'blur' ? background.amount : 0.5
  const color = background.kind === 'color' ? background.color : null
  const brand = useBrandColors().filter(
    (option) =>
      !COLORS.some((preset) => preset.color === option.hex.toLowerCase())
  )
  return (
    <div className='flex flex-col gap-3'>
      <OptionGrid
        aria-label={strings.canvas.background}
        value={background.kind === 'blur' ? BLUR : (color ?? '')}
        onValueChange={(value) =>
          edit((project) =>
            setBackground(
              project,
              value === BLUR
                ? { kind: 'blur', amount }
                : { kind: 'color', color: value }
            )
          )
        }
      >
        <OptionTile value={BLUR} label={strings.canvas.blur}>
          <BlurOnIcon className='text-muted-foreground' />
        </OptionTile>
        {COLORS.map((option) => (
          <OptionTile
            key={option.name}
            value={option.color}
            label={strings.canvas.colors[option.name]}
          >
            <span
              className='absolute inset-0'
              style={{ backgroundColor: option.color }}
            />
          </OptionTile>
        ))}
        {brand.map((option) => (
          <OptionTile
            key={option.id}
            value={option.hex}
            label={strings.brand.brandColor(
              option.name || option.hex.toUpperCase()
            )}
          >
            <span
              className='absolute inset-0'
              style={{ backgroundColor: option.hex }}
            />
          </OptionTile>
        ))}
      </OptionGrid>
      <CustomColor color={color} />
      {background.kind === 'blur' ? (
        <LiveSlider
          label={strings.canvas.blurStrength}
          value={amount}
          min={0}
          max={1}
          step={0.01}
          format={formatPercent}
          change={(project, next) =>
            setBackground(project, { kind: 'blur', amount: next })
          }
        />
      ) : null}
    </div>
  )
}

const BLUR = 'blur'

const COLORS = [
  { name: 'black', color: '#000000' },
  { name: 'white', color: '#ffffff' },
  { name: 'gray', color: '#808080' },
  { name: 'blue', color: '#5b8cff' },
  { name: 'pink', color: '#ff3b5c' },
] as const

const ratioShape = (ratio: Exclude<CanvasRatio, 'original'>) => {
  const [width = 1, height = 1] = ratio.split(':').map(Number)
  const scale = 22 / Math.max(width, height)
  return { width: width * scale, height: height * scale }
}
