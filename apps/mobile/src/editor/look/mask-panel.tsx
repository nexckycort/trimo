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
import { Spacing } from '@trimo/theme'
import { ScrollView, Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toast-store'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemIcon,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useSeekIntoClip } from '../framing/use-placed-clip'
import {
  useSelectedClip,
  useSelectedOverlay,
  useTool,
} from '../tools/tool-context'
import { LookSlider } from './look-slider'
import { hasHandle } from './mask-geometry'
import { liveMask, placeMask } from './placed-mask'

const NONE = 'none'

export function ClipMaskPanel() {
  const clip = useSelectedClip()
  const { edit } = useTool()
  useSeekIntoClip()
  return clip ? (
    <MaskControls target={{ kind: 'clip', id: clip.id }} mask={clip.mask}>
      <Button
        variant='outline'
        size='sm'
        testID='mask-apply-all'
        onPress={() => {
          edit((project) => copyClipMaskToAll(project, clip.id))
          toast(clip.mask ? strings.look.maskCopied : strings.look.maskCleared)
        }}
      >
        <ButtonText>{strings.filters.applyToAll}</ButtonText>
      </Button>
    </MaskControls>
  ) : null
}

export function OverlayMaskPanel() {
  const overlay = useSelectedOverlay()
  return overlay ? (
    <MaskControls
      target={{ kind: 'overlay', id: overlay.id }}
      mask={overlay.mask}
    />
  ) : null
}

function MaskControls({
  target,
  mask = null,
  children,
}: {
  target: LookTarget
  mask?: Mask | null
  children?: React.ReactNode
}) {
  const styles = useStyles()
  const { edit } = useTool()
  const update = (next: Mask | null) =>
    edit((project) => setMask(project, target, next))
  const placed = liveMask(mask ?? DEFAULT_MASK)
  const shape = mask?.shape ?? DEFAULT_MASK.shape
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.panel}>
      <ToggleGroup
        type='single'
        value={mask?.shape ?? NONE}
        accessibilityLabel={strings.look.mask}
        onValueChange={(value) => {
          const next = MaskShape.literals.find((literal) => literal === value)
          update(chooseMaskShape(mask, next ?? null))
        }}
      >
        <ToggleGroupItem
          value={NONE}
          accessibilityLabel={strings.look.maskNone}
        >
          <ToggleGroupItemIcon name={SHAPE_SYMBOLS.none} />
        </ToggleGroupItem>
        {MaskShape.literals.map((option) => (
          <ToggleGroupItem
            key={option}
            value={option}
            accessibilityLabel={strings.look.shapes[option]}
          >
            <ToggleGroupItemIcon name={SHAPE_SYMBOLS[option]} />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <LookSlider
        label={strings.look.feather}
        value={placed.feather}
        range='unit'
        disabled={mask === null}
        change={(project, feather) => placeMask(project, target, { feather })}
      />
      {children}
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
        <View style={styles.space} />
        <Button
          variant='outline'
          size='sm'
          disabled={mask === null || !isPlaced(mask)}
          onPress={() => {
            if (mask) update({ ...mask, ...MASK_PLACEMENT })
          }}
        >
          <ButtonText>{strings.look.reset}</ButtonText>
        </Button>
      </View>
      <View>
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
      </View>
    </ScrollView>
  )
}

const always = () => true

const PLACEMENT_ROWS = [
  {
    key: 'x',
    label: strings.framing.positionX,
    range: 'position',
    applies: always,
  },
  {
    key: 'y',
    label: strings.framing.positionY,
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
    label: strings.framing.rotation,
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
  scroll: { flex: 1 },
  space: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 44,
  },
  label: { color: colors.foreground, fontSize: 14 },
}))
