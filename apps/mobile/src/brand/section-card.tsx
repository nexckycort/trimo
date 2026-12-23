import type { BrandColor, BrandMedia } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import type { ReactNode } from 'react'
import {
  Image,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native'
import { FontText } from '@/editor/text/font-text'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { type BrandSection, SECTION_SYMBOLS } from './brand-sections'
import { brandMediaUri } from './brand-store'

export function SectionCard({
  section,
  count,
  style,
  children,
}: {
  section: BrandSection
  count: number
  style?: StyleProp<ViewStyle>
  children: ReactNode
}) {
  const styles = useStyles()
  const router = useRouter()
  const title = strings.brand.sections[section]
  const meta = strings.brand.counts[section](count)
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={`${title}, ${meta}`}
      onPress={() => router.push(`/brand/${section}`)}
      style={({ pressed }) => [
        styles.card,
        style,
        pressed ? styles.pressed : null,
      ]}
    >
      {children}
    </Pressable>
  )
}

export function SectionHeader({
  section,
  count,
}: {
  section: BrandSection
  count: number
}) {
  const theme = useColors()
  const styles = useStyles()
  return (
    <View style={styles.header}>
      <View style={styles.icon}>
        {section === 'fonts' ? (
          <Text style={styles.iconText} allowFontScaling={false}>
            Aa
          </Text>
        ) : (
          <SymbolView
            name={SECTION_SYMBOLS[section]}
            size={20}
            tintColor={theme.foreground}
          />
        )}
      </View>
      <View style={styles.titles}>
        <Text style={styles.title} numberOfLines={1}>
          {strings.brand.sections[section]}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {strings.brand.counts[section](count)}
        </Text>
      </View>
      <SymbolView name={CHEVRON} size={16} tintColor={theme.mutedForeground} />
    </View>
  )
}

export function ColorStrip({ colors }: { colors: readonly BrandColor[] }) {
  const styles = useStyles()
  const shown = colors.slice(0, 5)
  return (
    <View style={styles.preview}>
      {shown.length === 0
        ? PLACEHOLDERS.map((key) => (
            <View key={key} style={[styles.pill, styles.placeholder]} />
          ))
        : shown.map((color) => (
            <View
              key={color.id}
              style={[styles.pill, { backgroundColor: color.hex }]}
            />
          ))}
    </View>
  )
}

export function FontSample({ fonts }: { fonts: readonly string[] }) {
  const styles = useStyles()
  const shown = fonts.slice(0, 2)
  return (
    <View style={[styles.preview, styles.centered]}>
      {shown.length === 0 ? (
        <Text style={[styles.sample, styles.muted]} allowFontScaling={false}>
          Aa
        </Text>
      ) : (
        shown.map((font) => (
          <FontText
            key={font}
            font={font}
            style={styles.sample}
            allowFontScaling={false}
          >
            Aa
          </FontText>
        ))
      )}
    </View>
  )
}

export function PhotoStack({ media }: { media: readonly BrandMedia[] }) {
  const styles = useStyles()
  const shown = media.slice(0, 3)
  return (
    <View style={[styles.preview, styles.centered]}>
      {shown.length === 0 ? (
        <View style={[styles.photo, styles.placeholder]} />
      ) : (
        shown.map((photo, index) => (
          <Image
            key={photo.id}
            source={{ uri: brandMediaUri(photo) }}
            resizeMode='cover'
            resizeMethod='resize'
            style={[styles.photo, PHOTO_TILTS[shown.length - 1]?.[index]]}
          />
        ))
      )}
    </View>
  )
}

export function MediaTiles({ media }: { media: readonly BrandMedia[] }) {
  const styles = useStyles()
  const shown = media.slice(0, 3)
  return (
    <View style={styles.tiles}>
      {shown.length === 0
        ? PLACEHOLDERS.slice(0, 3).map((key) => (
            <View key={key} style={[styles.tile, styles.placeholder]} />
          ))
        : shown.map((item) => (
            <View key={item.id} style={styles.tile}>
              <Image
                source={{ uri: brandMediaUri(item) }}
                resizeMode='contain'
                resizeMethod='resize'
                style={styles.tileImage}
              />
            </View>
          ))}
    </View>
  )
}

const CHEVRON = {
  ios: 'chevron.right',
  android: 'chevron_right',
  web: 'chevron_right',
} as const

const PLACEHOLDERS = ['a', 'b', 'c', 'd', 'e'] as const

const tilt = StyleSheet.create({
  left: { transform: [{ translateY: 6 }, { rotate: '-10deg' }] },
  center: { zIndex: 1 },
  right: { transform: [{ translateY: 6 }, { rotate: '10deg' }] },
})

const PHOTO_TILTS = [
  [null],
  [tilt.left, tilt.right],
  [tilt.left, tilt.center, tilt.right],
] as const

const useStyles = createStyles((theme) => ({
  card: {
    flex: 1,
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 22,
    borderCurve: 'continuous',
    backgroundColor: theme.card,
  },
  pressed: { opacity: 0.7 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.muted,
  },
  iconText: { color: theme.foreground, fontSize: 16, fontWeight: '700' },
  titles: { flex: 1 },
  title: { color: theme.foreground, fontSize: 17, fontWeight: '600' },
  meta: { color: theme.mutedForeground, fontSize: 13 },
  preview: { height: 72, flexDirection: 'row', gap: Spacing.xs },
  centered: { alignItems: 'center', justifyContent: 'center' },
  pill: { flex: 1, borderRadius: 14, borderCurve: 'continuous' },
  placeholder: { backgroundColor: theme.muted },
  sample: {
    color: theme.foreground,
    fontSize: 40,
    marginHorizontal: Spacing.xs,
  },
  muted: { color: theme.mutedForeground },
  photo: {
    width: 64,
    height: 64,
    marginHorizontal: -10,
    borderRadius: 6,
    borderWidth: 3,
    borderColor: theme.foreground,
  },
  tiles: { flexDirection: 'row', gap: Spacing.sm },
  tile: {
    flex: 1,
    height: 64,
    maxWidth: 72,
    padding: Spacing.sm,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: theme.muted,
  },
  tileImage: { width: '100%', height: '100%' },
}))
