import {
  chooseMaskShape,
  copyClipMaskToAll,
  DEFAULT_MASK,
  type LookTarget,
  MASK_PLACEMENT,
  type Mask,
  MaskShape,
  maskPlacement,
  setMask,
} from '@trimo/core'
import { toast } from 'sonner'
import BlockIcon from '~icons/material-symbols/block'
import CircleIcon from '~icons/material-symbols/circle-outline'
import CropLandscapeIcon from '~icons/material-symbols/crop-landscape-outline'
import FavoriteIcon from '~icons/material-symbols/favorite-outline'
import SplitscreenTopIcon from '~icons/material-symbols/splitscreen-top-outline'
import StarIcon from '~icons/material-symbols/star-outline'
import ViewDayIcon from '~icons/material-symbols/view-day-outline'
import { Button } from '@/components/ui/button'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import {
  useLiveSelectedClip,
  useLiveSelectedOverlay,
} from '../tools/tool-hooks'
import { LookSlider } from './look-slider'
import { hasHandle } from './mask-box-math'
import { liveMask, placeMask } from './placed-mask'

export function ClipMaskPanel() {
  const clip = useLiveSelectedClip()
  return clip ? (
    <MaskControls
      target={{ kind: 'clip', id: clip.id }}
      mask={clip.mask ?? null}
    >
      <Button
        variant='outline'
        size='sm'
        onClick={() => {
          edit((project) => copyClipMaskToAll(project, clip.id))
          toast(clip.mask ? strings.look.maskCopied : strings.look.maskCleared)
        }}
      >
        {strings.filters.applyToAll}
      </Button>
    </MaskControls>
  ) : null
}

export function OverlayMaskPanel() {
  const overlay = useLiveSelectedOverlay()
  return overlay ? (
    <MaskControls
      target={{ kind: 'overlay', id: overlay.id }}
      mask={overlay.mask ?? null}
    />
  ) : null
}

function MaskControls({
  target,
  mask,
  children,
}: {
  target: LookTarget
  mask: Mask | null
  children?: React.ReactNode
}) {
  const update = (next: Mask | null) =>
    edit((project) => setMask(project, target, next))
  const placed = liveMask(mask ?? DEFAULT_MASK)
  const shape = mask?.shape ?? DEFAULT_MASK.shape
  return (
    <div className='flex flex-col gap-4'>
      <OptionGrid
        aria-label={strings.look.mask}
        value={mask?.shape ?? NONE}
        onValueChange={(value) => {
          const next = MaskShape.literals.find((literal) => literal === value)
          update(chooseMaskShape(mask, next ?? null))
        }}
      >
        <OptionTile value={NONE} label={strings.look.maskNone}>
          <BlockIcon className='text-muted-foreground' />
        </OptionTile>
        {MaskShape.literals.map((option) => {
          const Icon = SHAPE_ICONS[option]
          return (
            <OptionTile
              key={option}
              value={option}
              label={strings.look.shapes[option]}
            >
              <Icon />
            </OptionTile>
          )
        })}
      </OptionGrid>
      <LookSlider
        label={strings.look.feather}
        value={placed.feather}
        range='unit'
        disabled={mask === null}
        change={(project, feather) => placeMask(project, target, { feather })}
      />
      <label className='flex items-center justify-between gap-3 text-sm has-disabled:opacity-50'>
        {strings.look.invert}
        <input
          type='checkbox'
          role='switch'
          checked={mask?.invert ?? false}
          disabled={mask === null}
          onChange={(event) => {
            if (mask) update({ ...mask, invert: event.target.checked })
          }}
          className='size-4 accent-tint'
        />
      </label>
      {PLACEMENT_ROWS.filter((row) => row.applies(shape)).map((row) => (
        <LookSlider
          key={row.key}
          label={row.label}
          value={placed[row.key]}
          range={row.range}
          disabled={mask === null}
          change={(project, value) =>
            placeMask(project, target, { [row.key]: value })
          }
        />
      ))}
      <Button
        variant='outline'
        size='sm'
        disabled={mask === null || !isPlaced(mask)}
        onClick={() => {
          if (mask) update({ ...mask, ...MASK_PLACEMENT })
        }}
      >
        {strings.look.reset}
      </Button>
      {children}
    </div>
  )
}

const always = () => true

const PLACEMENT_ROWS = [
  {
    key: 'x',
    label: strings.webVisual.positionX,
    range: 'position',
    applies: always,
  },
  {
    key: 'y',
    label: strings.webVisual.positionY,
    range: 'position',
    applies: always,
  },
  {
    key: 'width',
    label: strings.look.maskWidth,
    range: 'size',
    applies: (shape: MaskShape) => hasHandle(shape, 'width'),
  },
  {
    key: 'height',
    label: strings.look.maskHeight,
    range: 'size',
    applies: (shape: MaskShape) => hasHandle(shape, 'height'),
  },
  {
    key: 'rotation',
    label: strings.webVisual.rotation,
    range: 'degrees',
    applies: always,
  },
] as const

const isPlaced = (mask: Mask) => {
  const placed = maskPlacement(mask)
  return PLACEMENT_ROWS.some(
    (row) => placed[row.key] !== MASK_PLACEMENT[row.key]
  )
}

const NONE = 'none'

const SHAPE_ICONS = {
  circle: CircleIcon,
  rect: CropLandscapeIcon,
  heart: FavoriteIcon,
  star: StarIcon,
  linear: SplitscreenTopIcon,
  mirror: ViewDayIcon,
} satisfies Record<MaskShape, unknown>
