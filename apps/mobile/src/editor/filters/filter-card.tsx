import { Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import { Pressable, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'

export function FilterCard({
  label,
  size,
  selected,
  onPress,
  onLongPress,
  favorite,
  onToggleFavorite,
  badge,
  testID,
  children,
}: {
  label: string
  size: number
  selected: boolean
  onPress: () => void
  onLongPress?: () => void
  favorite?: boolean
  onToggleFavorite?: () => void
  badge?: React.ReactNode
  testID?: string
  children: React.ReactNode
}) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <View style={[styles.card, { width: size, height: size }]}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        testID={testID}
        onPress={onPress}
        onLongPress={onLongPress}
        style={styles.body}
      >
        <View style={styles.preview}>{children}</View>
        <View style={styles.caption}>
          <Text style={styles.label} numberOfLines={1}>
            {label}
          </Text>
        </View>
      </Pressable>
      {selected ? <View pointerEvents='none' style={styles.selected} /> : null}
      {onToggleFavorite && size / 2 > BOOKMARK_END ? (
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={
            favorite
              ? strings.filters.removeFavorite
              : strings.filters.addFavorite
          }
          accessibilityState={{ selected: favorite }}
          testID={testID && `${testID}-favorite`}
          hitSlop={Math.min(BOOKMARK_SLOP, size / 2 - BOOKMARK_END - 1)}
          onPress={onToggleFavorite}
          style={styles.bookmark}
        >
          <SymbolView
            name={favorite ? BOOKMARKED : BOOKMARK}
            size={14}
            tintColor={colors.primaryForeground}
          />
        </Pressable>
      ) : null}
      {badge}
    </View>
  )
}

const BOOKMARK = {
  ios: 'bookmark',
  android: 'bookmark_border',
  web: 'bookmark_border',
} as const

const BOOKMARKED = {
  ios: 'bookmark.fill',
  android: 'bookmark',
  web: 'bookmark',
} as const

const RADIUS = 10
const BOOKMARK_INSET = 4
const BOOKMARK_SIZE = 22
const BOOKMARK_END = BOOKMARK_INSET + BOOKMARK_SIZE
const BOOKMARK_SLOP = 8

const useStyles = createStyles((colors) => ({
  card: { borderRadius: RADIUS, borderCurve: 'continuous' },
  body: {
    flex: 1,
    borderRadius: RADIUS,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  preview: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 3,
    backgroundColor: colors.scrim,
  },
  label: {
    color: colors.primaryForeground,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  selected: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: RADIUS,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: colors.selection,
  },
  bookmark: {
    position: 'absolute',
    top: BOOKMARK_INSET,
    left: BOOKMARK_INSET,
    width: BOOKMARK_SIZE,
    height: BOOKMARK_SIZE,
    borderRadius: BOOKMARK_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.scrim,
  },
}))
