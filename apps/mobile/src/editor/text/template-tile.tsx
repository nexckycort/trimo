import type { PlainTextLayer } from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import type { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { createStyles } from '@/theme/use-theme'
import { FontText } from './font-text'

type Look = Pick<
  PlainTextLayer,
  'font' | 'color' | 'background' | 'box' | 'stroke' | 'shadow'
>

type TileProps = {
  label: string
  selected?: boolean
  testID: string
  width?: number
  onPress: () => void
  onLongPress?: () => void
}

const TILE_WIDTH = 92
export const TILE_HEIGHT = 64
export const TEMPLATE_HEIGHT = TILE_HEIGHT + 20

export function TemplateTile({
  look,
  sample,
  ...props
}: TileProps & { look: Look; sample: ReactNode }) {
  const styles = useStyles()
  return (
    <TileFrame {...props}>
      <View
        style={
          look.background
            ? [
                styles.box,
                look.box && {
                  backgroundColor: look.box.color,
                  borderRadius: look.box.radius * 18,
                  borderBottomRightRadius: look.box.tail
                    ? 2
                    : look.box.radius * 18,
                },
              ]
            : null
        }
      >
        <FontText
          font={look.font}
          style={[styles.sample, lookStyle(look)]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
          allowFontScaling={false}
        >
          {sample}
        </FontText>
      </View>
    </TileFrame>
  )
}

export function TileFrame({
  label,
  selected = false,
  testID,
  width = TILE_WIDTH,
  onPress,
  onLongPress,
  children,
}: TileProps & { children: ReactNode }) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[styles.option, { width }]}
    >
      <View style={[styles.tile, { width }, selected && styles.selected]}>
        {children}
      </View>
      <Text
        style={[styles.label, selected && styles.selectedLabel]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  )
}

const lookStyle = (look: Look) => ({
  color: look.color,
  textShadowColor: look.stroke?.color ?? media.textShadow,
  textShadowRadius: look.stroke || look.shadow ? 3 : 0,
  textShadowOffset: { width: 0, height: look.stroke ? 0 : 1 },
})

const useStyles = createStyles((colors) => ({
  option: { alignItems: 'center', gap: Spacing.xs },
  tile: {
    height: TILE_HEIGHT,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    backgroundColor: colors.muted,
  },
  selected: { borderColor: colors.tint },
  box: {
    backgroundColor: media.dim,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  sample: { fontSize: 18 },
  label: { color: colors.mutedForeground, fontSize: 11 },
  selectedLabel: { color: colors.foreground },
}))
