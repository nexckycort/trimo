import { formatTimecode } from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import {
  Image,
  type ImageSourcePropType,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { strings } from '@/i18n/strings'
import { fontFamily } from '@/theme/fonts'
import { createStyles } from '@/theme/use-theme'

export function BuiltInCard({
  testID,
  poster,
  durationUs,
  texts,
  onPress,
}: {
  testID: string
  poster: ImageSourcePropType
  durationUs: number
  texts: { name: string; tagline: string; hint: string }
  onPress: () => void
}) {
  const styles = useStyles()
  return (
    <Pressable
      testID={testID}
      accessibilityRole='button'
      accessibilityLabel={`${texts.name}. ${texts.tagline}`}
      accessibilityHint={texts.hint}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
    >
      <Image source={poster} resizeMode='cover' style={styles.poster} />
      <View style={styles.shade} />
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{formatTimecode(durationUs)}</Text>
      </View>
      <View style={styles.caption}>
        <View style={styles.texts}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
            {texts.name}
          </Text>
          <Text numberOfLines={2} style={styles.tagline}>
            {texts.tagline}
          </Text>
        </View>
        <View style={styles.use}>
          <Text style={styles.useText}>{strings.templates.use}</Text>
        </View>
      </View>
    </Pressable>
  )
}

const useStyles = createStyles((colors) => ({
  card: {
    aspectRatio: 1.05,
    maxHeight: 420,
    borderRadius: 24,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  pressed: { opacity: 0.85 },
  poster: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: `linear-gradient(to bottom, transparent 55%, ${media.scrim})`,
  },
  badge: {
    position: 'absolute',
    top: Spacing.md,
    right: Spacing.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: media.scrim,
  },
  badgeText: {
    color: media.foreground,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  caption: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    bottom: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.md,
  },
  texts: { flex: 1 },
  title: {
    color: media.foreground,
    fontFamily: fontFamily.display,
    fontSize: 30,
    lineHeight: 36,
    textTransform: 'uppercase',
  },
  tagline: { color: media.foreground, fontSize: 14 },
  use: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  useText: {
    color: colors.primaryForeground,
    fontSize: 14,
    fontWeight: '700',
  },
}))
