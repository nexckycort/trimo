import {
  chooseMaskShape,
  DEFAULT_MASK,
  type Mask,
  MaskShape,
  setMask,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import { Switch } from '@/components/ui/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemIcon,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useSelectedOverlay, useTool } from '../tools/tool-context'
import { LookSlider } from './look-slider'

const NONE = 'none'

export function MaskPanel() {
  const styles = useStyles()
  const overlay = useSelectedOverlay()
  const { edit } = useTool()
  if (!overlay) return null
  const mask = overlay.mask ?? null
  const target = { kind: 'overlay', id: overlay.id } as const
  const update = (next: Mask | null) =>
    edit((project) => setMask(project, target, next))
  return (
    <View style={styles.panel}>
      <ToggleGroup
        type='single'
        value={mask?.shape ?? NONE}
        accessibilityLabel={strings.look.mask}
        onValueChange={(value) => {
          const shape = MaskShape.literals.find((literal) => literal === value)
          update(chooseMaskShape(mask, shape ?? null))
        }}
      >
        <ToggleGroupItem
          value={NONE}
          accessibilityLabel={strings.look.maskNone}
        >
          <ToggleGroupItemIcon name={SHAPE_SYMBOLS.none} />
        </ToggleGroupItem>
        {MaskShape.literals.map((shape) => (
          <ToggleGroupItem
            key={shape}
            value={shape}
            accessibilityLabel={strings.look.shapes[shape]}
          >
            <ToggleGroupItemIcon name={SHAPE_SYMBOLS[shape]} />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <LookSlider
        label={strings.look.feather}
        value={mask?.feather ?? DEFAULT_MASK.feather}
        range='unit'
        disabled={mask === null}
        change={(project, feather) =>
          mask ? setMask(project, target, { ...mask, feather }) : project
        }
      />
      <View style={styles.row}>
        <Text style={styles.label} maxFontSizeMultiplier={1.5}>
          {strings.look.invert}
        </Text>
        <Switch
          checked={mask?.invert ?? false}
          disabled={mask === null}
          accessibilityLabel={strings.look.invert}
          onCheckedChange={(invert) => {
            if (mask) update({ ...mask, invert })
          }}
        />
      </View>
    </View>
  )
}

const SHAPE_SYMBOLS = {
  none: { ios: 'circle.slash', android: 'block', web: 'block' },
  circle: { ios: 'circle', android: 'circle', web: 'circle' },
  rect: { ios: 'rectangle', android: 'crop_landscape', web: 'crop_landscape' },
  heart: { ios: 'heart', android: 'favorite', web: 'favorite' },
  star: { ios: 'star', android: 'star', web: 'star' },
  linear: {
    ios: 'rectangle.tophalf.inset.filled',
    android: 'splitscreen_top',
    web: 'splitscreen_top',
  },
  mirror: {
    ios: 'rectangle.center.inset.filled',
    android: 'view_day',
    web: 'view_day',
  },
} as const

const useStyles = createStyles((colors) => ({
  panel: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  label: { color: colors.foreground, fontSize: 14 },
}))
