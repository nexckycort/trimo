import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { fontFace, TEXT_FONTS } from '@/editor/text/fonts'
import { strings } from '@/i18n/strings'
import { toggleBrandFont } from './brand-kit'
import { updateBrandKit, useBrandKit } from './brand-store'

export function BrandFonts() {
  return (
    <View style={styles.list}>
      {TEXT_FONTS.map((font) => (
        <BrandFontRow key={font.id} id={font.id} label={font.label} />
      ))}
    </View>
  )
}

function BrandFontRow({ id, label }: { id: string; label: string }) {
  const favorite = useBrandKit((kit) => kit.fonts.includes(id))
  return (
    <Pressable
      accessibilityRole='checkbox'
      accessibilityLabel={strings.brand.favorite(label)}
      accessibilityState={{ checked: favorite }}
      android_ripple={RIPPLE}
      onPress={() => {
        void Haptics.selectionAsync()
        updateBrandKit((kit) => toggleBrandFont(kit, id))
      }}
      style={styles.row}
    >
      <Text style={[styles.sample, fontFace(id)]} allowFontScaling={false}>
        Aa
      </Text>
      <Text style={styles.label}>{label}</Text>
      <SymbolView
        name={favorite ? STAR_ON : STAR_OFF}
        size={20}
        tintColor={favorite ? Colors.primary : Colors.textSecondary}
      />
    </Pressable>
  )
}

const STAR_ON = { ios: 'star.fill', android: 'star', web: 'star' } as const
const STAR_OFF = {
  ios: 'star',
  android: 'star_outline',
  web: 'star_outline',
} as const

const RIPPLE = { color: Colors.border }

const styles = StyleSheet.create({
  list: {
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  sample: { width: 40, color: Colors.text, fontSize: 20 },
  label: { flex: 1, color: Colors.text, fontSize: 16 },
})
