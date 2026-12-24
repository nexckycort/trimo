import {
  chooseMaskShape,
  DEFAULT_MASK,
  type Mask,
  MaskShape,
  setMask,
} from '@trimo/core'
import BlockIcon from '~icons/material-symbols/block'
import CircleIcon from '~icons/material-symbols/circle-outline'
import CropLandscapeIcon from '~icons/material-symbols/crop-landscape-outline'
import FavoriteIcon from '~icons/material-symbols/favorite-outline'
import SplitscreenTopIcon from '~icons/material-symbols/splitscreen-top-outline'
import StarIcon from '~icons/material-symbols/star-outline'
import ViewDayIcon from '~icons/material-symbols/view-day-outline'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { useLiveSelectedOverlay } from '../tools/tool-hooks'
import { LookSlider } from './look-slider'

export function MaskPanel() {
  const overlay = useLiveSelectedOverlay()
  if (!overlay) return null
  const mask = overlay.mask ?? null
  const target = { kind: 'overlay', id: overlay.id } as const
  const update = (next: Mask | null) =>
    edit((project) => setMask(project, target, next))
  return (
    <div className='flex flex-col gap-4'>
      <OptionGrid
        aria-label={strings.look.mask}
        value={mask?.shape ?? NONE}
        onValueChange={(value) => {
          const shape = MaskShape.literals.find((literal) => literal === value)
          update(chooseMaskShape(mask, shape ?? null))
        }}
      >
        <OptionTile value={NONE} label={strings.look.maskNone}>
          <BlockIcon className='text-muted-foreground' />
        </OptionTile>
        {MaskShape.literals.map((shape) => {
          const Icon = SHAPE_ICONS[shape]
          return (
            <OptionTile
              key={shape}
              value={shape}
              label={strings.look.shapes[shape]}
            >
              <Icon />
            </OptionTile>
          )
        })}
      </OptionGrid>
      <LookSlider
        label={strings.look.feather}
        value={mask?.feather ?? DEFAULT_MASK.feather}
        range='unit'
        disabled={mask === null}
        change={(project, feather) =>
          mask ? setMask(project, target, { ...mask, feather }) : project
        }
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
    </div>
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
