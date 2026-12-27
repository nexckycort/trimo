import { MAX_BRAND_COLORS, type MediaCategory, mediaIn } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useShallow } from 'zustand/react/shallow'
import { Toaster } from '@/components/ui/toast'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { readable } from '@/shell/layout'
import { TAB_BAR_CLEARANCE } from '@/shell/tab-bar'
import { createStyles, useColors } from '@/theme/use-theme'
import { AddColorDialog } from './add-color-dialog'
import { AddResourceSheet } from './add-resource-sheet'
import { importBrandMedia } from './brand-media'
import { BRAND_ACCENT } from './brand-sections'
import { brandLoadError, useBrandKit } from './brand-store'
import { KitRow } from './kit-row'
import {
  ColorStrip,
  FontSample,
  MediaTiles,
  PhotoStack,
  SectionCard,
  SectionHeader,
} from './section-card'

export function BrandScreen() {
  const theme = useColors()
  const styles = useStyles()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [colorOpen, setColorOpen] = useState(false)
  const full = useBrandKit((kit) => kit.colors.length >= MAX_BRAND_COLORS)
  if (brandLoadError)
    return (
      <SafeAreaView style={styles.screen}>
        <Text accessibilityRole='alert' style={styles.kitsTitle}>
          {brandLoadError}
        </Text>
      </SafeAreaView>
    )
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + TAB_BAR_CLEARANCE },
        ]}
      >
        <Text style={styles.title} accessibilityRole='header'>
          {strings.brand.title}
        </Text>
        <Text style={styles.kitsTitle} accessibilityRole='header'>
          {strings.brand.myKits}
        </Text>
        <View style={styles.kits}>
          <KitRow />
        </View>
        <View style={styles.grid}>
          <View style={styles.pair}>
            <ColorsCard />
            <FontsCard />
          </View>
          <View style={styles.pair}>
            <PhotosCard />
            <MediaCard category='elements' />
          </View>
          <View style={styles.pair}>
            <MediaCard category='icons' />
            <MediaCard category='graphics' />
          </View>
          <LogosCard />
        </View>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.brand.addResource}
          onPress={() => setSheetOpen(true)}
          style={({ pressed }) => [styles.add, pressed ? styles.pressed : null]}
        >
          <SymbolView
            name={ADD_ICON}
            size={20}
            tintColor={theme.primaryForeground}
          />
          <Text style={styles.addText}>{strings.brand.addResource}</Text>
        </Pressable>
      </ScrollView>
      <AddResourceSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onChooseSection={(section) => {
          if (section === 'colors') {
            if (full) return toast(strings.brand.full(MAX_BRAND_COLORS))
            setColorOpen(true)
          }
          if (section === 'fonts') router.push('/brand/fonts')
        }}
        onChooseSource={async (category, source) => {
          if ((await importBrandMedia(category, source)) > 0)
            router.push(`/brand/${category}`)
        }}
      />
      <Toaster />
      <AddColorDialog open={colorOpen} onOpenChange={setColorOpen} />
    </SafeAreaView>
  )
}

function ColorsCard() {
  const colors = useBrandKit((kit) => kit.colors)
  return (
    <SectionCard section='colors' count={colors.length}>
      <SectionHeader section='colors' count={colors.length} />
      <ColorStrip colors={colors} />
    </SectionCard>
  )
}

function FontsCard() {
  const fonts = useBrandKit((kit) => kit.fonts)
  return (
    <SectionCard section='fonts' count={fonts.length}>
      <SectionHeader section='fonts' count={fonts.length} />
      <FontSample fonts={fonts} />
    </SectionCard>
  )
}

function PhotosCard() {
  const photos = useBrandKit(useShallow((kit) => mediaIn(kit, 'photos')))
  return (
    <SectionCard section='photos' count={photos.length}>
      <SectionHeader section='photos' count={photos.length} />
      <PhotoStack media={photos} />
    </SectionCard>
  )
}

function MediaCard({ category }: { category: MediaCategory }) {
  const media = useBrandKit(useShallow((kit) => mediaIn(kit, category)))
  return (
    <SectionCard section={category} count={media.length}>
      <SectionHeader section={category} count={media.length} />
      <MediaTiles media={media} />
    </SectionCard>
  )
}

function LogosCard() {
  const styles = useStyles()
  const logos = useBrandKit(useShallow((kit) => mediaIn(kit, 'logos')))
  return (
    <SectionCard section='logos' count={logos.length} style={styles.wide}>
      <View style={styles.wideHeader}>
        <SectionHeader section='logos' count={logos.length} />
      </View>
      <View style={styles.wideTiles}>
        <MediaTiles media={logos} />
      </View>
    </SectionCard>
  )
}

const ADD_ICON = { ios: 'plus', android: 'add', web: 'add' } as const

const useStyles = createStyles((theme) => ({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { ...readable, gap: Spacing.lg },
  title: {
    color: theme.foreground,
    fontSize: 32,
    fontWeight: '800',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  kitsTitle: {
    color: BRAND_ACCENT,
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: Spacing.lg,
  },
  kits: { marginBottom: Spacing.xs },
  grid: { gap: Spacing.md, paddingHorizontal: Spacing.lg },
  pair: { flexDirection: 'row', gap: Spacing.md },
  wide: { flexDirection: 'row', alignItems: 'center' },
  wideHeader: { flex: 1 },
  wideTiles: { flex: 1.2 },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    minHeight: 56,
    marginHorizontal: Spacing.lg,
    borderRadius: 28,
    backgroundColor: theme.primary,
  },
  addText: { color: theme.primaryForeground, fontSize: 17, fontWeight: '600' },
  pressed: { opacity: 0.8 },
}))
