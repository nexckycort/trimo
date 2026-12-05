import { addOverlay } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { useShallow } from 'zustand/react/shallow'
import { type BrandMedia, type MediaCategory, mediaIn } from '@/brand/brand-kit'
import { brandMediaAsset } from '@/brand/brand-media'
import { SECTION_SYMBOLS } from '@/brand/brand-sections'
import { brandMediaUri, useBrandKit } from '@/brand/brand-store'
import { Button, ButtonText } from '@/components/ui/button'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemIcon,
} from '@/components/ui/toggle-group'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useTool } from '../tools/tool-context'

const CATEGORIES = [
  'logos',
  'elements',
  'icons',
  'graphics',
  'photos',
] as const satisfies readonly MediaCategory[]

const CELL = 64

export function BrandMediaPanel() {
  const styles = useStyles()
  const { edit, playheadUs, select, closePanel, pause } = useTool()
  const router = useRouter()
  const firstFilled = useBrandKit(
    (kit) =>
      CATEGORIES.find((category) => mediaIn(kit, category).length > 0) ??
      CATEGORIES[0]
  )
  const [picked, setPicked] = useState<MediaCategory | null>(null)
  const category = picked ?? firstFilled
  const media = useBrandKit(useShallow((kit) => mediaIn(kit, category)))

  const place = async (item: BrandMedia) => {
    const atUs = playheadUs.get()
    const asset = await brandMediaAsset(item)
    const overlayId = randomUUID()
    edit((project) => addOverlay(project, asset, overlayId, atUs))
    closePanel()
    select({ scope: 'overlay', id: overlayId })
  }

  return (
    <View style={styles.panel}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categories}
      >
        <ToggleGroup
          type='single'
          value={category}
          accessibilityLabel={strings.brand.editorTool}
          onValueChange={(value) => {
            const next = CATEGORIES.find((option) => option === value)
            if (next) setPicked(next)
          }}
        >
          {CATEGORIES.map((option) => (
            <ToggleGroupItem
              key={option}
              value={option}
              accessibilityLabel={strings.brand.sections[option]}
            >
              <ToggleGroupItemIcon name={SECTION_SYMBOLS[option]} />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </ScrollView>
      {media.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{strings.brand.editorEmpty}</Text>
          <Button
            variant='outline'
            size='sm'
            onPress={() => {
              void pause()
              closePanel()
              router.push(`/brand/${category}`)
            }}
          >
            <ButtonText>{strings.brand.openKit}</ButtonText>
          </Button>
        </View>
      ) : (
        <FlatList
          horizontal
          data={media}
          keyExtractor={mediaKey}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.grid}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole='button'
              accessibilityLabel={strings.brand.sections[item.category]}
              onPress={() => void place(item)}
              style={styles.cell}
            >
              <Image
                source={{ uri: brandMediaUri(item) }}
                resizeMode='contain'
                resizeMethod='resize'
                style={styles.image}
              />
            </Pressable>
          )}
        />
      )}
    </View>
  )
}

const mediaKey = (media: BrandMedia) => media.id

const useStyles = createStyles((colors) => ({
  panel: { gap: Spacing.sm, paddingBottom: Spacing.md },
  categories: { paddingHorizontal: Spacing.lg },
  grid: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  cell: {
    width: CELL,
    height: CELL,
    padding: Spacing.xs,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors.muted,
  },
  image: { width: '100%', height: '100%' },
  empty: {
    alignItems: 'flex-start',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  emptyText: { color: colors.mutedForeground, fontSize: 14 },
}))
