import { memo, useState } from 'react'
import { FlatList, Image, Text, View } from 'react-native'
import { useShallow } from 'zustand/react/shallow'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import {
  type BrandMedia,
  type MediaCategory,
  mediaIn,
  moveBrandMedia,
  removeBrandMedia,
} from './brand-kit'
import { importBrandMedia } from './brand-media'
import { FILES_ICON, GALLERY_ICON } from './brand-sections'
import { brandMediaUri, updateBrandKit, useBrandKit } from './brand-store'
import { ResourceMenuContent } from './resource-menu'
import { GRID_COLUMNS, useGridTile } from './use-grid-tile'

export function MediaSection({ category }: { category: MediaCategory }) {
  const styles = useStyles()
  const media = useBrandKit(useShallow((kit) => mediaIn(kit, category)))
  const size = useGridTile()
  return (
    <FlatList
      data={media}
      keyExtractor={mediaKey}
      numColumns={GRID_COLUMNS}
      extraData={size}
      contentContainerStyle={styles.content}
      columnWrapperStyle={styles.row}
      ListEmptyComponent={<EmptyMedia category={category} />}
      renderItem={({ item, index }) => (
        <MediaTile
          media={item}
          size={size}
          first={index === 0}
          last={index === media.length - 1}
        />
      )}
    />
  )
}

function EmptyMedia({ category }: { category: MediaCategory }) {
  const styles = useStyles()
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{strings.brand.mediaEmpty}</Text>
      <View style={styles.emptyActions}>
        <Button
          variant='outline'
          onPress={() => void importBrandMedia(category, 'gallery')}
        >
          <ButtonIcon name={GALLERY_ICON} />
          <ButtonText>{strings.brand.fromGallery}</ButtonText>
        </Button>
        <Button
          variant='outline'
          onPress={() => void importBrandMedia(category, 'files')}
        >
          <ButtonIcon name={FILES_ICON} />
          <ButtonText>{strings.brand.fromFiles}</ButtonText>
        </Button>
      </View>
    </View>
  )
}

const MediaTile = memo(function MediaTile({
  media,
  size,
  first,
  last,
}: {
  media: BrandMedia
  size: number
  first: boolean
  last: boolean
}) {
  const styles = useStyles()
  const [menuOpen, setMenuOpen] = useState(false)
  const title = strings.brand.sections[media.category]
  const cover = media.category === 'photos'
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger
        accessibilityLabel={title}
        accessibilityHint={strings.brand.resourceOptions}
        onLongPress={() => setMenuOpen(true)}
        style={[
          styles.tile,
          cover ? null : styles.padded,
          { width: size, height: size },
        ]}
      >
        <Image
          source={{ uri: brandMediaUri(media) }}
          resizeMode={cover ? 'cover' : 'contain'}
          resizeMethod='resize'
          style={styles.image}
        />
      </DropdownMenuTrigger>
      <ResourceMenuContent
        title={title}
        first={first}
        last={last}
        onMove={(by) =>
          updateBrandKit((kit) => moveBrandMedia(kit, media.id, by))
        }
        onRemove={() =>
          updateBrandKit((kit) => removeBrandMedia(kit, media.id))
        }
      />
    </DropdownMenu>
  )
})

const mediaKey = (media: BrandMedia) => media.id

const useStyles = createStyles((theme) => ({
  content: { gap: Spacing.md, padding: Spacing.lg },
  row: { gap: Spacing.md },
  tile: {
    overflow: 'hidden',
    borderRadius: 18,
    borderCurve: 'continuous',
    backgroundColor: theme.card,
  },
  padded: { padding: Spacing.md },
  image: { width: '100%', height: '100%' },
  empty: { gap: Spacing.lg },
  emptyText: { color: theme.mutedForeground, fontSize: 15 },
  emptyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
}))
