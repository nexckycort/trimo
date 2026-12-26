import { media, Spacing } from '@trimo/theme'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import {
  Image,
  type ImageSourcePropType,
  Pressable,
  Text,
  View,
} from 'react-native'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'

export function BuiltInCard({
  testID,
  width,
  poster,
  symbol,
  detail,
  texts,
  onPress,
}: {
  testID: string
  width: number
  poster: ImageSourcePropType
  symbol: SymbolViewProps['name']
  detail: string
  texts: { name: string; tagline: string; hint: string }
  onPress: () => void
}) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <Pressable
      testID={testID}
      accessibilityRole='button'
      accessibilityLabel={`${texts.name}. ${texts.tagline}. ${detail}`}
      accessibilityHint={texts.hint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { width },
        pressed ? styles.pressed : null,
      ]}
    >
      <View style={styles.cover}>
        <Image source={poster} resizeMode='cover' style={styles.poster} />
        <View style={styles.play}>
          <SymbolView name={PLAY} size={18} tintColor={media.foreground} />
        </View>
      </View>
      <View>
        <Text numberOfLines={1} style={styles.name}>
          {texts.name}
        </Text>
        <View style={styles.detail}>
          <SymbolView
            name={symbol}
            size={16}
            tintColor={colors.mutedForeground}
          />
          <Text numberOfLines={1} style={styles.detailText}>
            {detail}
          </Text>
        </View>
      </View>
      <View style={styles.use}>
        <Text numberOfLines={1} style={styles.useText}>
          {strings.templates.use}
        </Text>
      </View>
    </Pressable>
  )
}

const PLAY = {
  ios: 'play.fill',
  android: 'play_arrow',
  web: 'play_arrow',
} as const

const PLAY_SIZE = 32

const useStyles = createStyles((colors) => ({
  card: { gap: Spacing.sm },
  pressed: { opacity: 0.85 },
  cover: {
    aspectRatio: 0.6884,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  poster: { width: '100%', height: '100%' },
  play: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
    width: PLAY_SIZE,
    height: PLAY_SIZE,
    borderRadius: PLAY_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: media.scrim,
  },
  name: { color: colors.foreground, fontSize: 16, fontWeight: '700' },
  detail: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  detailText: {
    flexShrink: 1,
    color: colors.mutedForeground,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  use: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  useText: {
    color: colors.primaryForeground,
    fontSize: 14,
    fontWeight: '700',
  },
}))
