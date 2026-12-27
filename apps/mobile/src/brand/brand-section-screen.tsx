import { MAX_BRAND_COLORS, type MediaCategory } from '@trimo/core'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Pressable } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Toaster } from '@/components/ui/toast'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { AddColorDialog } from './add-color-dialog'
import { BrandHeader } from './brand-header'
import { importBrandMedia } from './brand-media'
import {
  type BrandSection,
  FILES_ICON,
  GALLERY_ICON,
  isMediaCategory,
} from './brand-sections'
import { useBrandKit } from './brand-store'
import { ColorsSection } from './colors-section'
import { FontsSection } from './fonts-section'
import { MediaSection } from './media-section'

export function BrandSectionScreen({ section }: { section: BrandSection }) {
  const styles = useStyles()
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <BrandHeader title={strings.brand.sections[section]}>
        {section === 'colors' ? <AddColorButton /> : null}
        {isMediaCategory(section) ? (
          <AddMediaButton category={section} />
        ) : null}
      </BrandHeader>
      {section === 'colors' ? <ColorsSection /> : null}
      {section === 'fonts' ? <FontsSection /> : null}
      {isMediaCategory(section) ? <MediaSection category={section} /> : null}
      <Toaster />
    </SafeAreaView>
  )
}

function AddColorButton() {
  const theme = useColors()
  const styles = useStyles()
  const [open, setOpen] = useState(false)
  const full = useBrandKit((kit) => kit.colors.length >= MAX_BRAND_COLORS)
  return (
    <>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={
          full ? strings.brand.full(MAX_BRAND_COLORS) : strings.brand.addColor
        }
        accessibilityState={{ disabled: full }}
        disabled={full}
        hitSlop={12}
        onPress={() => setOpen(true)}
        style={full ? styles.disabled : null}
      >
        <SymbolView name={ADD_ICON} size={24} tintColor={theme.tint} />
      </Pressable>
      <AddColorDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

function AddMediaButton({ category }: { category: MediaCategory }) {
  const theme = useColors()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        accessibilityLabel={strings.brand.addResource}
        hitSlop={12}
      >
        <SymbolView name={ADD_ICON} size={24} tintColor={theme.tint} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        <DropdownMenuItem
          onSelect={() => void importBrandMedia(category, 'gallery')}
        >
          <DropdownMenuItemIcon name={GALLERY_ICON} />
          <DropdownMenuItemText>
            {strings.brand.fromGallery}
          </DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => void importBrandMedia(category, 'files')}
        >
          <DropdownMenuItemIcon name={FILES_ICON} />
          <DropdownMenuItemText>{strings.brand.fromFiles}</DropdownMenuItemText>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const ADD_ICON = { ios: 'plus', android: 'add', web: 'add' } as const

const useStyles = createStyles((theme) => ({
  screen: { flex: 1, backgroundColor: theme.background },
  disabled: { opacity: 0.4 },
}))
