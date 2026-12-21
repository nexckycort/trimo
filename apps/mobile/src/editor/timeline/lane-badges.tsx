import { Radius } from '@trimo/theme'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { View } from 'react-native'
import { space } from '@/components/ui/tokens'
import { createStyles, useColors } from '@/theme/use-theme'
import {
  OVERLAY_HEIGHT,
  OVERLAY_TOP,
  TEXT_HEIGHT,
  type TimelineLayout,
} from './geometry'

export function LaneBadges({ layout }: { layout: TimelineLayout }) {
  return (
    <>
      {layout.overlayRows.length > 0 ? (
        <LaneBadge top={OVERLAY_TOP} height={OVERLAY_HEIGHT} symbol={OVERLAY} />
      ) : null}
      {layout.textRows.length > 0 ? (
        <LaneBadge top={layout.textTop} height={TEXT_HEIGHT} symbol={TEXT} />
      ) : null}
    </>
  )
}

function LaneBadge({
  top,
  height,
  symbol,
}: {
  top: number
  height: number
  symbol: SymbolViewProps['name']
}) {
  const colors = useColors()
  const styles = useStyles()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
      style={[styles.badge, { top, height }]}
    >
      <SymbolView name={symbol} size={16} tintColor={colors.foreground} />
    </View>
  )
}

const OVERLAY = {
  ios: 'square.on.square',
  android: 'picture_in_picture',
  web: 'picture_in_picture',
} as const

const TEXT = { ios: 'textformat', android: 'title', web: 'title' } as const

const useStyles = createStyles((colors) => ({
  badge: {
    position: 'absolute',
    pointerEvents: 'none',
    left: space.sm,
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.clip,
    borderCurve: 'continuous',
    backgroundColor: colors.muted,
  },
}))
