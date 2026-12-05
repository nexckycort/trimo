import * as Haptics from 'expo-haptics'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import type { MediaCategory } from './brand-kit'
import type { MediaSource } from './brand-media'
import {
  BRAND_SECTIONS,
  type BrandSection,
  FILES_ICON,
  GALLERY_ICON,
  isMediaCategory,
  SECTION_SYMBOLS,
} from './brand-sections'

export function AddResourceSheet({
  open,
  onOpenChange,
  onChooseSection,
  onChooseSource,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onChooseSection: (section: 'colors' | 'fonts') => void
  onChooseSource: (category: MediaCategory, source: MediaSource) => void
}) {
  const [category, setCategory] = useState<MediaCategory | null>(null)
  const close = (next: boolean) => {
    if (!next) setCategory(null)
    onOpenChange(next)
  }
  const choose = (section: BrandSection) => {
    if (isMediaCategory(section)) {
      setCategory(section)
      return
    }
    close(false)
    onChooseSection(section)
  }
  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>
            {category
              ? strings.brand.sections[category]
              : strings.brand.addResourceTitle}
          </SheetTitle>
        </SheetHeader>
        <View style={styles.list}>
          {category ? (
            <>
              <ChoiceRow
                label={strings.brand.fromGallery}
                symbol={GALLERY_ICON}
                onPress={() => {
                  close(false)
                  onChooseSource(category, 'gallery')
                }}
              />
              <ChoiceRow
                label={strings.brand.fromFiles}
                symbol={FILES_ICON}
                onPress={() => {
                  close(false)
                  onChooseSource(category, 'files')
                }}
              />
            </>
          ) : (
            BRAND_SECTIONS.map((section) => (
              <ChoiceRow
                key={section}
                label={strings.brand.sections[section]}
                symbol={SECTION_SYMBOLS[section]}
                onPress={() => choose(section)}
              />
            ))
          )}
        </View>
      </SheetContent>
    </Sheet>
  )
}

function ChoiceRow({
  label,
  symbol,
  onPress,
}: {
  label: string
  symbol: SymbolViewProps['name']
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      android_ripple={RIPPLE}
      onPress={() => {
        void Haptics.selectionAsync()
        onPress()
      }}
      style={styles.row}
    >
      <View style={styles.icon}>
        <SymbolView name={symbol} size={18} tintColor={Colors.text} />
      </View>
      <Text style={styles.label}>{label}</Text>
      <SymbolView name={CHEVRON} size={14} tintColor={Colors.textSecondary} />
    </Pressable>
  )
}

const CHEVRON = {
  ios: 'chevron.right',
  android: 'chevron_right',
  web: 'chevron_right',
} as const

const RIPPLE = { color: Colors.border }

const styles = StyleSheet.create({
  list: { paddingBottom: Spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceRaised,
  },
  label: { flex: 1, color: Colors.text, fontSize: 16 },
})
